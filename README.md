# NoorHelp

A time tracker that makes your day visible and offers a better escape than the one you reach for.
No login, no backend of its own, no AI. Everything is stored in the browser.

## Deploy (Vercel)

`vercel.json` builds with `npm run build` and serves `dist/`. `api/quran.js` is a serverless function.

Set these in Vercel, Project Settings, Environment Variables (Production):

| name | value |
| --- | --- |
| `QF_CLIENT_ID` | Quran Foundation API client id |
| `QF_CLIENT_SECRET` | Quran Foundation API client secret |

They are read only inside `api/quran.js` and never reach the browser. Optional: `QF_TRANSLATION_ID` (default 20, Sahih International) and `QF_TAFSIR_ID` (default 169, Ibn Kathir abridged, English).

`QAF_API_KEY` is the Qaf API key (qaf.ai, Settings, API). It is read only inside `api/deeper.js`, which searches classical sources for the "More from classical sources" link.

`/api/quran?verse=1:3` returns the Arabic, translation and word by word. `/api/quran?tafsir=1:3` returns the tafsir.

## Roots (Quranic Universal Library)

`public/data/word-roots.json` maps `surah:ayah:word` to a root, and `public/data/root-stats.json` holds how often each root occurs.
Make both from QUL's word-root SQLite file (needs Node 22.13 or newer), then commit them:

```
node scripts/build-word-roots.mjs path/to/word-root.db
```

Without these files the cards still work and show the hand written roots only.

## Cards

Hand written cards live in `src/content.js`. Add an object and it appears in the feed. Verses of Al-Fatihah, Ar-Ra'd, Ar-Rahman,
Ad-Duha, Ash-Sharh, Al-'Asr and Al-Baqarah 1 to 20 are also generated from the API.

## Local

```
npm install
npm run build
```
