#!/usr/bin/env node

import { readFile, writeFile } from "node:fs/promises";

const inputFile = process.argv[2] || "hovercat-seo-data.json";
const outputFile = process.argv[3] || "hovercat-seo-report.md";
const report = JSON.parse(await readFile(inputFile, "utf8"));

const number = value => Number(value || 0);
const pct = (current, previous) => previous
  ? `${((current - previous) / previous * 100).toFixed(1)}%`
  : "비교 기준 없음";
const integer = value => number(value).toLocaleString("ko-KR");
const percent = value => `${(number(value) * 100).toFixed(2)}%`;
const position = value => value == null ? "—" : number(value).toFixed(1);
const delta = (current, previous, format = integer) => {
  const difference = number(current) - number(previous);
  return `${format(current)} (직전 ${format(previous)}, ${difference >= 0 ? "+" : ""}${format(difference)}, ${pct(number(current), number(previous))})`;
};

const currentGsc = report.searchConsole.current;
const previousGsc = report.searchConsole.previous;
const range = report.searchConsole.periods;
const lines = [
  "# HoverCat 일일 SEO 데이터 보고서",
  "",
  `- 생성: ${report.generatedAt}`,
  `- GSC 데이터 최신 완전 날짜: ${report.searchConsole.latestFinalDate}`,
  `- 기간: 최근 ${range.current.startDate}~${range.current.endDate}, 직전 ${range.previous.startDate}~${range.previous.endDate}`,
  "- 출처: Google Search Console API와 Google Analytics Data API 직접 조회",
  `- GA4 속성: ${report.ga4.property}; 플랫폼 필터: ${report.ga4.platformFilter}`,
  "",
  "## Search Console 전체 (웹 검색)",
  "",
  `- 클릭: ${delta(currentGsc.clicks, previousGsc.clicks)}`,
  `- 노출: ${delta(currentGsc.impressions, previousGsc.impressions)}`,
  `- CTR: ${percent(currentGsc.ctr)} (직전 ${percent(previousGsc.ctr)})`,
  `- 평균 게재순위: ${position(currentGsc.averagePosition)} (직전 ${position(previousGsc.averagePosition)})`,
  "",
  "## 언어별 페이지",
  "",
  "| 언어 | 페이지 | 클릭 (최근 / 직전) | 노출 (최근 / 직전) | CTR (최근 / 직전) | 평균 순위 (최근 / 직전) |",
  "|---|---|---:|---:|---:|---:|",
];

const language = url => {
  const segment = new URL(url).pathname.split("/").filter(Boolean)[1];
  return ({ undefined: "한국어", en: "영어", ja: "일본어", es: "스페인어" })[segment] || "한국어";
};

for (const page of report.searchConsole.pages) {
  const now = page.searchConsole.current;
  const before = page.searchConsole.previous;
  lines.push(`| ${language(page.url)} | ${page.url} | ${integer(now.clicks)} / ${integer(before.clicks)} | ${integer(now.impressions)} / ${integer(before.impressions)} | ${percent(now.ctr)} / ${percent(before.ctr)} | ${position(now.averagePosition)} / ${position(before.averagePosition)} |`);
}

lines.push("", "## Search Console 관측 검색어", "", "현재 기간 노출 상위 검색어 (최대 10개, 언어 페이지별)", "");
for (const page of report.searchConsole.pages) {
  const top = page.searchConsole.observedQueries.slice(0, 10);
  lines.push(`### ${language(page.url)} — ${page.url}`, "");
  if (!top.length) lines.push("- 관측된 검색어 행 없음");
  else for (const row of top) {
    lines.push(`- ${row.query}: 노출 ${integer(row.current.impressions)}, 클릭 ${integer(row.current.clicks)}, CTR ${percent(row.current.ctr)}, 평균 순위 ${position(row.current.averagePosition)}`);
  }
  lines.push("");
}

const ga4Current = report.ga4.current;
const ga4Previous = report.ga4.previous;
lines.push(
  "## GA4 웹 데이터",
  "",
  `- 사용자: ${delta(ga4Current.totalUsers, ga4Previous.totalUsers)}`,
  `- 세션: ${delta(ga4Current.sessions, ga4Previous.sessions)}`,
  `- 참여 세션: ${delta(ga4Current.engagedSessions, ga4Previous.engagedSessions)}`,
  `- 참여율: ${percent(ga4Current.engagementRate)} (직전 ${percent(ga4Previous.engagementRate)})`,
  `- 주요 이벤트: ${delta(ga4Current.keyEvents, ga4Previous.keyEvents)}`,
  "",
  "## 데이터 참고",
  "",
  ...report.searchConsole.dataNotes.map(note => `- ${note}`),
  ...report.ga4.dataNotes.map(note => `- ${note}`),
  "- 이 자동 보고서는 지표와 변화를 정리하며, AI 최적화 판단이나 웹페이지 수정·배포를 수행하지 않습니다.",
  "",
);

await writeFile(outputFile, `${lines.join("\n")}\n`, "utf8");
process.stdout.write(`Wrote ${outputFile}\n`);
