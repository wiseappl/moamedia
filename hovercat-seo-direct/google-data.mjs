#!/usr/bin/env node

import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";

const SITE_URL = "https://imoamedia.com/hovercat/";
const PAGE_URLS = [
  SITE_URL,
  `${SITE_URL}en/`,
  `${SITE_URL}ja/`,
  `${SITE_URL}es/`,
];
const SCOPES = [
  "https://www.googleapis.com/auth/webmasters.readonly",
  "https://www.googleapis.com/auth/analytics.readonly",
];
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const CREDENTIAL_DIR = process.env.HOVERCAT_GOOGLE_CREDENTIAL_DIR ||
  path.join(process.env.USERPROFILE || homedir(), ".codex", "credentials", "hovercat-seo-direct");
const CLIENT_FILE = process.env.HOVERCAT_GOOGLE_OAUTH_CLIENT ||
  path.join(CREDENTIAL_DIR, "hovercat-google-oauth-client.json");
const TOKEN_FILE = process.env.HOVERCAT_GOOGLE_OAUTH_TOKEN ||
  path.join(CREDENTIAL_DIR, "hovercat-google-oauth-token.json");

function dateString(date) {
  return date.toISOString().slice(0, 10);
}

function shiftDate(date, days) {
  const shifted = new Date(`${date}T00:00:00.000Z`);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return dateString(shifted);
}

function dateRanges(endDate) {
  return {
    current: { startDate: shiftDate(endDate, -27), endDate },
    previous: { startDate: shiftDate(endDate, -55), endDate: shiftDate(endDate, -28) },
  };
}

async function readJsonFile(filePath, label) {
  try {
    return JSON.parse(await readFile(filePath, "utf8"));
  } catch (error) {
    throw new Error(`${label} not found or invalid at ${filePath}. See hovercat-seo-direct/README.md.`, { cause: error });
  }
}

async function readOAuthClient() {
  try {
    const stored = JSON.parse(await readFile(CLIENT_FILE, "utf8"));
    const client = stored.installed || stored.web;
    if (client?.client_id) return client;
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw new Error(`Google OAuth client JSON is invalid at ${CLIENT_FILE}.`, { cause: error });
    }
  }
  throw new Error("Google OAuth client JSON not found at " + CLIENT_FILE + ". Download the OAuth client JSON from Google Cloud Console and save it there. This client requires its client_secret for token exchange.");
}

function tokenRequestBody(fields, client) {
  const body = { ...fields, client_id: client.client_id };
  if (client.client_secret) body.client_secret = client.client_secret;
  return new URLSearchParams(body);
}

async function saveTokens(tokens) {
  await mkdir(path.dirname(TOKEN_FILE), { recursive: true });
  await writeFile(TOKEN_FILE, `${JSON.stringify(tokens, null, 2)}\n`, { mode: 0o600 });
}

async function authorizeUser() {
  const client = await readOAuthClient();
  if (!client.client_secret) {
    throw new Error("Google OAuth client JSON at " + CLIENT_FILE + " has no client_secret. Download the complete OAuth client JSON for the matching client and replace this file.");
  }
  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(48).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const server = createServer();

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  const redirectUri = `http://127.0.0.1:${address.port}`;
  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  for (const [name, value] of Object.entries({
    client_id: client.client_id,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
  })) authUrl.searchParams.set(name, value);

  process.stdout.write(`Open this Google authorization URL in the site-owner account:\n${authUrl}\n`);
  try {
    const code = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("OAuth authorization timed out after 10 minutes.")), 10 * 60 * 1000);
      server.on("request", (request, response) => {
        const callback = new URL(request.url, redirectUri);
        if (callback.searchParams.get("state") !== state) {
          response.writeHead(400, { "content-type": "text/plain; charset=utf-8" });
          response.end("OAuth state mismatch. Close this page and retry authorization.");
          return;
        }
        const oauthError = callback.searchParams.get("error");
        if (oauthError) {
          clearTimeout(timer);
          response.writeHead(400, { "content-type": "text/plain; charset=utf-8" });
          response.end("Google authorization was not completed. You can close this tab.");
          reject(new Error(`Google OAuth authorization failed: ${oauthError}`));
          return;
        }
        const authorizationCode = callback.searchParams.get("code");
        if (!authorizationCode) return;
        clearTimeout(timer);
        response.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
        response.end("Google read-only access authorized. You can close this tab.");
        resolve(authorizationCode);
      });
    });

    const response = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: tokenRequestBody({
        code,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
        code_verifier: verifier,
      }, client),
      signal: AbortSignal.timeout(30000),
    });
    const tokens = await response.json();
    if (!response.ok) throw new Error(`Google OAuth token error (${response.status}): ${JSON.stringify(tokens)}`);
    if (!tokens.refresh_token) throw new Error("Google did not return a refresh token. Revoke this app's access and authorize again with offline access.");
    await saveTokens({
      refresh_token: tokens.refresh_token,
      access_token: tokens.access_token,
      expires_at: Date.now() + Number(tokens.expires_in || 3600) * 1000,
      scope: tokens.scope,
    });
    process.stdout.write(`Read-only Google credentials saved outside the repository at ${TOKEN_FILE}\n`);
  } finally {
    server.close();
  }
}

async function getAccessToken() {
  // GitHub Actions can pass a short-lived token minted through Workload Identity
  // Federation. Keep local OAuth as the default for desktop runs.
  const suppliedToken = process.env.GOOGLE_ACCESS_TOKEN?.trim();
  if (suppliedToken) return suppliedToken;

  const client = await readOAuthClient();
  if (!client.client_secret) {
    throw new Error("Google OAuth client JSON at " + CLIENT_FILE + " has no client_secret. Download the complete OAuth client JSON for the matching client and replace this file.");
  }
  const tokens = await readJsonFile(TOKEN_FILE, "Google OAuth token file");
  if (!tokens.refresh_token) throw new Error("OAuth token file has no refresh_token. Run this script with --authorize.");
  if (tokens.access_token && Number(tokens.expires_at) > Date.now() + 60000) return tokens.access_token;

  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: tokenRequestBody({
      refresh_token: tokens.refresh_token,
      grant_type: "refresh_token",
    }, client),
    signal: AbortSignal.timeout(30000),
  });
  const refreshed = await response.json();
  if (!response.ok) throw new Error(`Google OAuth refresh error (${response.status}): ${JSON.stringify(refreshed)}`);
  const updated = {
    ...tokens,
    access_token: refreshed.access_token,
    expires_at: Date.now() + Number(refreshed.expires_in || 3600) * 1000,
    scope: refreshed.scope || tokens.scope,
  };
  await saveTokens(updated);
  return updated.access_token;
}

async function googleJson(url, token, init = {}) {
  const response = await fetch(url, {
    ...init,
    headers: {
      authorization: `Bearer ${token}`,
      ...(init.body ? { "content-type": "application/json" } : {}),
      ...init.headers,
    },
    signal: AbortSignal.timeout(60000),
  });
  const body = await response.json();
  if (!response.ok) throw new Error(`Google API error (${response.status}): ${JSON.stringify(body)}`);
  return body;
}

async function searchConsoleQuery(token, range, dimensions = []) {
  const url = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(SITE_URL)}/searchAnalytics/query`;
  const body = {
    startDate: range.startDate,
    endDate: range.endDate,
    type: "web",
    dataState: "final",
    rowLimit: 25000,
    ...(dimensions.length ? { dimensions } : {}),
  };
  const result = await googleJson(url, token, { method: "POST", body: JSON.stringify(body) });
  return (result.rows || []).map(row => ({
    keys: row.keys || [],
    clicks: Number(row.clicks || 0),
    impressions: Number(row.impressions || 0),
    ctr: Number(row.ctr || 0),
    position: Number(row.position || 0),
  }));
}

async function latestFinalGscDate(token) {
  const today = dateString(new Date());
  const endDate = shiftDate(today, -1);
  const startDate = shiftDate(endDate, -20);
  const rows = await searchConsoleQuery(token, { startDate, endDate }, ["date"]);
  const last = rows.map(row => row.keys[0]).filter(Boolean).sort().at(-1);
  if (!last) throw new Error(`Search Console returned no final web data for ${startDate} through ${endDate}.`);
  return last;
}

function summarizeSearchRows(rows) {
  const clicks = rows.reduce((sum, row) => sum + row.clicks, 0);
  const impressions = rows.reduce((sum, row) => sum + row.impressions, 0);
  const weightedPosition = rows.reduce((sum, row) => sum + row.position * row.impressions, 0);
  return {
    clicks,
    impressions,
    ctr: impressions ? clicks / impressions : 0,
    averagePosition: impressions ? weightedPosition / impressions : null,
  };
}

async function discoverGa4Property(token) {
  const configured = process.env.HOVERCAT_GA4_PROPERTY_ID?.trim();
  if (configured) return configured.startsWith("properties/") ? configured : `properties/${configured}`;

  const matches = [];
  let pageToken;
  do {
    const url = new URL("https://analyticsadmin.googleapis.com/v1beta/accountSummaries");
    url.searchParams.set("pageSize", "200");
    if (pageToken) url.searchParams.set("pageToken", pageToken);
    const result = await googleJson(url, token);
    for (const account of result.accountSummaries || []) {
      for (const property of account.propertySummaries || []) {
        if (/hovercat/i.test(property.displayName || "")) {
          matches.push({ property: property.property, displayName: property.displayName });
        }
      }
    }
    pageToken = result.nextPageToken;
  } while (pageToken);

  const unique = [...new Map(matches.map(item => [item.property, item])).values()];
  if (unique.length !== 1) {
    throw new Error(`Expected one accessible GA4 property with “HoverCat” in its name; found ${unique.length}. Set HOVERCAT_GA4_PROPERTY_ID to the correct property ID. Matches: ${JSON.stringify(unique)}`);
  }
  return unique[0].property;
}

function webFilter(extra = []) {
  return {
    andGroup: {
      expressions: [
        { filter: { fieldName: "platform", stringFilter: { matchType: "EXACT", value: "web", caseSensitive: false } } },
        ...extra,
      ],
    },
  };
}

function metricValue(row, name) {
  const index = row?.metricHeaders?.findIndex(header => header.name === name) ?? -1;
  return index >= 0 ? row.metricValues?.[index]?.value ?? "0" : "0";
}

async function ga4Report(token, property, range, dimensions, metrics, dimensionFilter = webFilter()) {
  const url = `https://analyticsdata.googleapis.com/v1beta/${property}:runReport`;
  return googleJson(url, token, {
    method: "POST",
    body: JSON.stringify({
      dateRanges: [{ startDate: range.startDate, endDate: range.endDate }],
      ...(dimensions.length ? { dimensions: dimensions.map(name => ({ name })) } : {}),
      metrics: metrics.map(name => ({ name })),
      dimensionFilter,
      limit: 10000,
      keepEmptyRows: false,
    }),
  });
}

function rowObject(row, dimensionNames, metricNames) {
  const result = {};
  dimensionNames.forEach((name, index) => { result[name] = row.dimensionValues?.[index]?.value ?? ""; });
  metricNames.forEach(name => { result[name] = metricValue(row, name); });
  return result;
}

async function ga4Snapshot(token, property, range) {
  const coreMetrics = ["totalUsers", "sessions", "engagedSessions", "engagementRate", "keyEvents"];
  const totals = await ga4Report(token, property, range, [], coreMetrics);
  const organicFilter = webFilter([
    { filter: { fieldName: "sessionDefaultChannelGroup", stringFilter: { matchType: "EXACT", value: "Organic Search", caseSensitive: false } } },
  ]);
  const organic = await ga4Report(token, property, range,
    ["landingPagePlusQueryString"], ["totalUsers", "sessions", "engagedSessions", "engagementRate", "keyEvents"], organicFilter);
  const keyEvents = await ga4Report(token, property, range,
    ["eventName"], ["keyEvents"], webFilter());
  const playClicks = await ga4Report(token, property, range,
    ["eventName", "linkUrl"], ["eventCount", "keyEvents"], webFilter([
      { filter: { fieldName: "linkUrl", stringFilter: { matchType: "CONTAINS", value: "play.google.com", caseSensitive: false } } },
    ]));

  const totalsRow = totals.rows?.[0];
  const pagePaths = new Set(PAGE_URLS.map(url => new URL(url).pathname));
  return {
    ...Object.fromEntries(coreMetrics.map(name => [name, metricValue(totalsRow, name)])),
    organicLandingPages: (organic.rows || [])
      .map(row => rowObject(row, ["landingPagePlusQueryString"], ["totalUsers", "sessions", "engagedSessions", "engagementRate", "keyEvents"]))
      .filter(row => pagePaths.has(row.landingPagePlusQueryString.split("?")[0])),
    keyEventsByName: (keyEvents.rows || []).map(row => rowObject(row, ["eventName"], ["keyEvents"])),
    googlePlayOutbound: (playClicks.rows || []).map(row => rowObject(row,
      ["eventName", "linkUrl"], ["eventCount", "keyEvents"])),
  };
}

async function main() {
  if (process.argv.includes("--authorize")) return authorizeUser();
  const token = await getAccessToken();
  const latestGscDate = await latestFinalGscDate(token);
  const ranges = dateRanges(latestGscDate);
  const ga4Property = await discoverGa4Property(token);

  const [gscCurrentTotals, gscPreviousTotals, gscCurrentPages, gscPreviousPages,
    gscCurrentQueryPages, gscPreviousQueryPages, ga4Current, ga4Previous] = await Promise.all([
    searchConsoleQuery(token, ranges.current),
    searchConsoleQuery(token, ranges.previous),
    searchConsoleQuery(token, ranges.current, ["page"]),
    searchConsoleQuery(token, ranges.previous, ["page"]),
    searchConsoleQuery(token, ranges.current, ["query", "page"]),
    searchConsoleQuery(token, ranges.previous, ["query", "page"]),
    ga4Snapshot(token, ga4Property, ranges.current),
    ga4Snapshot(token, ga4Property, ranges.previous),
  ]);

  const pages = PAGE_URLS.map(url => {
    const current = summarizeSearchRows(gscCurrentPages.filter(row => row.keys[0] === url));
    const previous = summarizeSearchRows(gscPreviousPages.filter(row => row.keys[0] === url));
    const currentQueries = new Map(gscCurrentQueryPages
      .filter(row => row.keys[1] === url && row.keys[0])
      .map(row => [row.keys[0], row]));
    const previousQueries = new Map(gscPreviousQueryPages
      .filter(row => row.keys[1] === url && row.keys[0])
      .map(row => [row.keys[0], row]));
    const queries = [...new Set([...currentQueries.keys(), ...previousQueries.keys()])]
      .map(query => {
        const now = currentQueries.get(query) || { clicks: 0, impressions: 0, ctr: 0, position: 0 };
        const before = previousQueries.get(query) || { clicks: 0, impressions: 0, ctr: 0, position: 0 };
        return {
          query,
          current: { clicks: now.clicks, impressions: now.impressions, ctr: now.ctr, averagePosition: now.position || null },
          previous: { clicks: before.clicks, impressions: before.impressions, ctr: before.ctr, averagePosition: before.position || null },
        };
      })
      .sort((a, b) => b.current.impressions - a.current.impressions || b.current.clicks - a.current.clicks)
      .slice(0, 50);
    return { url, searchConsole: { current, previous, observedQueries: queries } };
  });

  const organicPages = new Map(ga4Current.organicLandingPages.map(row => [row.landingPagePlusQueryString, row]));
  for (const page of pages) {
    const pathname = new URL(page.url).pathname;
    page.ga4WebOrganic = organicPages.get(pathname) || null;
  }

  process.stdout.write(JSON.stringify({
    generatedAt: new Date().toISOString(),
    source: "Google Search Console API + Google Analytics Data API",
    searchConsole: {
      property: SITE_URL,
      searchType: "web",
      dataState: "final",
      latestFinalDate: latestGscDate,
      periods: ranges,
      current: summarizeSearchRows(gscCurrentTotals),
      previous: summarizeSearchRows(gscPreviousTotals),
      pages,
      dataNotes: ["Search Console query rows may omit some searches for privacy and API row limits."],
    },
    ga4: {
      property: ga4Property,
      platformFilter: "web",
      periods: ranges,
      current: ga4Current,
      previous: ga4Previous,
      dataNotes: ["GA4 rows are filtered to platform=web; Android app stream data is excluded.", "Google Play outbound clicks are returned only if GA4 records the outbound link URL and click event."],
    },
  }, null, 2) + "\n");
}

main().catch(error => {
  process.stderr.write(`${error.stack || error.message}\n`);
  process.exitCode = 1;
});
