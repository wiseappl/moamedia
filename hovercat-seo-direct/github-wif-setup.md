# GitHub Actions Google access

GitHub Actions can run the daily HoverCat data report while the local PC is off. The workflow uses GitHub OIDC and Google Workload Identity Federation, with no long-lived service-account key or copied OAuth token.

## Google identity already configured

- GitHub repository and branch: `wiseappl/moamedia` / `main`
- Workload Identity provider: `projects/361964326093/locations/global/workloadIdentityPools/hovercat-github/providers/hovercat-seo`
- Google service account: `hovercat-ga4-reporter@transboard-514005.iam.gserviceaccount.com`
- GA4 property: `567743446` (HoverCat Website)
- Search Console property: `https://imoamedia.com/hovercat/`

The provider condition restricts tokens to this repository's `main` branch. The existing service account has GA4 Viewer access and Restricted Search Console access. Its `roles/iam.workloadIdentityUser` binding permits this repository identity to impersonate it. The separate `hovercat-seo-github@imoamedia-search-console.iam.gserviceaccount.com` account is not used because Google did not accept it for the data properties.

## Add GitHub repository variables

In `wiseappl/moamedia` → **Settings → Secrets and variables → Actions → Variables**, add:

- `GCP_WORKLOAD_IDENTITY_PROVIDER` = `projects/361964326093/locations/global/workloadIdentityPools/hovercat-github/providers/hovercat-seo`
- `GCP_SERVICE_ACCOUNT` = `hovercat-ga4-reporter@transboard-514005.iam.gserviceaccount.com`
- `HOVERCAT_GA4_PROPERTY_ID` = `567743446`

These identifiers are not credentials. Do not add OAuth client JSON, refresh tokens, or service-account key JSON to GitHub.

## Workflow behavior

`.github/workflows/hovercat-seo-data.yml` runs daily at 09:00 Korea time and can also be started manually. It reads Search Console web data and GA4 data filtered to `platform=web`, then uploads a Korean metrics summary and its source JSON as a 30-day artifact.

This workflow collects and summarizes data only. It does not run Codex's AI SEO analysis or make page edits. The separate local Codex automation still requires the PC to be on; a fully unattended analysis and publishing workflow needs a separately configured analysis runtime and billing method.
