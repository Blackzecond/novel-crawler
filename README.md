# Novel Crawler

Novel Crawler is a Next.js app for collecting Chinese web-novel chapters, reading the original text, translating into Thai, and keeping a personal library in Supabase.

The production web app is deployed at [novel-crawler-sand.vercel.app](https://novel-crawler-sand.vercel.app). An optional Android APK wraps that deployed URL in Capacitor and adds an in-app WebView for sites that block the server fetch.

## Features

- Create a novel project from a table-of-contents URL, review the chapter list, and fetch chapter bodies.
- Read cached chapters with original text, Thai translation, copy, glossary lookup, and reading history.
- Translate and proofread with configurable AI providers, including per-project glossary terms and replacement rules.
- Search a shared dictionary and manage reusable glossary sets.
- Store projects, chapter text, translations, and pre-proofread drafts in Supabase when signed in; keep a local fallback when cloud storage is not configured.
- On Android, fall back to a manual in-app WebView capture when the server fetch hits a CAPTCHA or transport error. See [docs/android-wrapper.md](docs/android-wrapper.md).

## Getting started

1. Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_SUPABASE_URL` plus `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` if you want cloud storage and login.
2. Install dependencies and start the development server:

```bash
npm install
npm run dev
```

3. Open [http://localhost:3000](http://localhost:3000).

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Next.js development server |
| `npm run build` | Create a production build |
| `npm start` | Serve the production build |
| `npm test` | Run the Node.js unit tests in `tests/` |
| `npx tsc --noEmit` | Type-check the TypeScript sources |
| `npm run cap:sync` | Sync the Capacitor Android project |
| `npm run android:debug` | Sync Capacitor and assemble a debug APK |

CI runs `npm test`, `npx tsc --noEmit`, `npm run build`, and an Android debug compile on pull requests and `main`.

## Project structure

```text
app/                  Next.js App Router pages and API routes
  api/parse           Fetch and extract a chapter
  api/toc             Fetch and extract a table of contents
  api/cover           Look up a novel cover image
  read/               Reader
  project/            Project table of contents, glossary, and chapter fetch
  dictionary/         Shared dictionary
  glossary-sets/      Reusable glossary sets
  settings/ai/        AI provider settings
  login/              Supabase sign-in
components/           Shared UI
lib/                  Fetching, parsing, storage, glossary, and safety helpers
packages/capacitor-browser-fetch/
                      Android WebView plugin used by the wrapper
supabase/migrations/  Database schema
tests/                Unit tests
docs/android-wrapper.md
                      Android APK build and WebView capture notes
```

## Security

Server-side source fetches go through `lib/urlSafety.mjs`:

- `/api/parse`, `/api/toc`, and `/api/cover` accept only public `http:` / `https:` URLs.
- Localhost, loopback, link-local, private, and metadata hosts are rejected, including hostnames that resolve to those addresses.
- Redirects are followed manually, and every hop is re-validated before the next request. Invalid or disallowed URLs return HTTP 400.

Parsed chapter HTML is escaped before it is stored or rendered:

- `processNovelContent()` writes paragraph text through `escapeReaderText()`.
- Cached reader HTML is passed through `sanitizeReaderHtml()`, which neutralizes live tags while keeping already-escaped quotes and Thai text readable.

Android WebView cookies stay in the app-private cookie store. They are not copied into Supabase or forwarded as cookie headers to the Next.js server.

## Tests

```bash
npm test
npx tsc --noEmit
npm run build
```
