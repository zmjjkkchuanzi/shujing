# Contributing to Shujing

Thanks for helping creators understand their niche.

## Ways to contribute
- Report bugs and inaccurate niche detection via GitHub Issues (include platform, channel name/ID, expected vs actual).
- Improve translations in the i18n dictionaries (9 languages).
- Add platform adapters, sampling quality improvements, and UI polish.

## Development
1. Run locally: `node local-server.mjs` then open http://localhost:8788
2. Frontend is a single file: `public/index.html`. API is `functions/api.js` (Cloudflare Pages Functions / Workers format).
3. Keep data honesty: never fabricate historical follower curves or engagement rates. Label estimates and missing data clearly.
4. Do not commit secrets, tokens, or personal data.

## Pull requests
- Keep changes focused, describe testing (which channels/platforms you tried).
- By contributing, you agree your contribution is licensed under Apache-2.0.
