<p align="center">
  <img src="assets/logo.svg" alt="Shujing logo" width="160">
</p>

<h1 align="center">Shujing · 熟精</h1>

<p align="center">
  <strong>Know your niche. Know your tier. Know why you grow.</strong><br>
  Free, open-source creator niche analytics for YouTube &amp; Twitch (Bilibili included).
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-blue.svg"></a>
  <img alt="Languages: 9" src="https://img.shields.io/badge/languages-9-green.svg">
  <img alt="Deploy: Cloudflare Pages" src="https://img.shields.io/badge/deploy-Cloudflare%20Pages-orange.svg">
</p>

> **Live demo:** _coming soon — deploy your own in minutes (see below), or wait for the public demo link._

<!-- Screenshot placeholder: replace with docs/screenshot.png (1280px wide) -->
<p align="center"><em>[ Screenshot placeholder — landing page + channel report ]</em></p>

## What is Shujing?

Shujing （熟精， "master of the niche") evaluates a creator channel's **ecological niche**:

- **Niche detection** — auto-detect your content niche from bio, recent titles and categories, with the evidence shown. Or pick your niche manually (20 categories + sub-niches + custom keywords) and lock it.
- **Tier positioning** — Head / Mid / Tail / Dormant, with your percentile against sampled same-niche peers.
- **Growth attribution** — is your growth riding a rising niche, or is your content beating the niche? Monitoring snapshots answer this over time.
- **Ops analytics** — last-7-days upload views trend, upload cadence, median views, hit rate, engagement rate, views-per-follower, active hours, best/worst uploads, strengths & weaknesses diagnosis, and a next-week action list.
- **Monitoring** — track up to 50 channels for free, 7-day change, alerts (drop / inactivity / breakout), multi-channel comparison, downloadable weekly report.
- **9 languages** — English, 中文， Deutsch, Русский, Français, Español, Português, 日本語， 한국어. Switch in the header; reports and diagnosis follow your language.

Everything is **free and open source** — no paywall, no signup. Data lives in your browser (localStorage snapshots).

## Quick start (local)

```bash
node local-server.mjs
# open http://localhost:8788
```

No dependencies, no build step. Frontend is a single file (`public/index.html`); the API is one Cloudflare Pages Function (`functions/api.js`, route `/api`).

## Deploy to Cloudflare Pages (free)

1. Fork / push this repo to GitHub.
2. In Cloudflare Dashboard → **Workers & Pages → Create → Pages → Connect to Git**, pick this repo.
3. Build settings: **no build command**, output directory **`public`**.
4. Deploy. `functions/api.js` is picked up automatically as the `/api` endpoint.
5. Optional: attach a custom domain in Pages settings.

Free plan fit: unlimited bandwidth, 500 builds/month, 100k function requests/day — plenty for a public demo.

## How it works

- `public/index.html` — landing page + tool + pricing preview + FAQ (single file, i18n dictionaries embedded)
- `functions/api.js` — search / evaluate / avatar proxy / waitlist endpoints
  - `?action=search&platform=youtube|twitch|bilibili&q=...`
  - `?action=evaluate&platform=...&id=...&name=...[&track=&keyword=&source=]`
  - `?action=avatar&url=...` (allowlisted image proxy)
- `i18n-*.json` — translation dictionaries (420 entries per language)
- `wrangler.toml` — Cloudflare Pages config

## Data sources & honesty

- Real **public** data only. Subscriber/follower counts are platform-rounded.
- Historical follower curves are **not public** on any platform — trends build from monitoring snapshots stored in your browser. We never fabricate history.
- YouTube/Twitch engagement rate is unavailable from public pages; shown as missing, never estimated.
- Niche auto-detection is a transparent keyword model with evidence shown; manual selection/locking is supported.
- **Not affiliated with YouTube, Twitch, or Bilibili.** All platform names belong to their owners. Respect each platform's Terms of Service when self-hosting; add official APIs for production scale.

## Contributing

Issues and PRs welcome — especially niche-detection accuracy reports, translations, and new platform adapters. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[Apache-2.0](LICENSE). You may use, modify, and commercialize the code; keep the copyright/license notices, mark your changes, and don't use the Shujing name/logo to endorse your fork.
