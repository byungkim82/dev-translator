# Korean-English Translation Tool - Dev Translator

## Project Overview
**Purpose**: High-quality AI translation tool for Korean developers working at US companies (Slack communication)
**Stack**: React + Vite SPA, Cloudflare Workers API, D1 Database
**Core Value**: Translation → Slack paste in under 10 seconds, minimal manual corrections

## Architecture

### Tech Stack
- **Frontend**: React 19 SPA built with Vite, client routing with wouter
- **Backend**: Plain Cloudflare Worker (`worker/index.ts`), which also serves the static frontend
- **Database**: Cloudflare D1 (SQLite)
- **Styling**: Tailwind CSS v4
- **State Management**: TanStack Query for client-side data fetching
- **AI**: Gemini 3.1 Flash Lite (default) / Gemini 3.5 Flash (high-quality option) for translation, bge-m3 on Workers AI for similarity search

### Project Structure
```
dev-translator/
├── index.html                   # SPA entry (title, meta)
├── app/
│   ├── main.tsx                 # React mount
│   ├── App.tsx                  # Layout + client routes (wouter)
│   ├── page.tsx                 # Main translation page
│   ├── history/page.tsx         # History page with search/filter
│   ├── reading-history/page.tsx # EN→KO reading log
│   ├── settings/page.tsx        # Settings and stats page
│   ├── providers.tsx            # TanStack Query provider
│   ├── globals.css              # Tailwind CSS styles
│   └── api/*/route.ts           # API handlers: (request, env, ctx) => Response
│       # translate, read, similar, history, reading-history,
│       # settings, export, categorize, backfill
├── worker/
│   ├── index.ts                 # Worker entry: maps path + method to a handler
│   ├── index.test.ts            # API tests on in-memory SQLite + real migrations
│   └── test/d1.ts               # D1 stand-in for tests
├── components/                  # Navigation, TranslateForm, TranslationResult, TmPanel, ...
├── lib/
│   ├── ai/gemini.ts             # Gemini API wrapper (streaming)
│   ├── ai/embedding-edge.ts     # bge-m3 embeddings via Workers AI
│   ├── prompts.ts               # Translation prompt templates
│   ├── translate-core.ts        # Persistence + background embedding
│   ├── stream-protocol.ts       # NDJSON stream events
│   └── ...                      # cache, examples, similarity, utils
├── migrations/                  # D1 migrations (0001–0007)
├── docs/                        # Backlog (IMPROVEMENTS.md) and design docs
├── vite.config.mts              # Frontend build → dist/
└── wrangler.toml                # Worker, assets, D1 and AI bindings
```

## Features

### 1. Translation (Main Page)
- Korean text input with model and style selection
- Two model options: Gemini 3.1 Flash Lite (default, fast/cheap) and Gemini 3.5 Flash (higher quality)
- 4 translation styles:
  - Casual work (캐주얼 업무용) - default
  - Formal work (격식있는 업무용)
  - Very casual (매우 캐주얼)
  - Technical documentation (기술 문서용)
- One-click copy to clipboard
- Favorite toggle

### 2. Similar Translation Search
- Looks up similar past translations while typing (debounced) and after submit
- Uses bge-m3 via Workers AI (1024 dimensions), stored in `embedding_v2` in the background
- Cosine similarity threshold: 0.68
- Shows up to 3 similar translations
- Option to reuse a translation, or use favorites as few-shot examples

### 2b. Reading Mode (EN→KO)
- Streams a Korean translation of incoming English; never touches the `translations` table
- Finished readings are logged to the separate `reading_history` table (읽기 기록 tab)

### 3. History (History Page)
- Full-text search (Korean/English)
- Filters: category, style, favorites
- Sorting: newest, oldest, alphabetical
- Pagination (20 items per page)
- Inline editing of favorites/categories
- Delete functionality

### 4. Settings (Settings Page)
- Default model/style configuration
- Auto-copy toggle
- Usage statistics display
- Batch auto-categorization

### 5. Data Export
- CSV export with all translation fields

### 6. Auto-categorization
- 8 categories: Code Review, Bug Report, Feature Discussion, Meeting Schedule, Question, Update/Status, Casual Chat, Other
- Batch processing via Gemini API

## Database Schema

Simplified; `migrations/` is the source of truth.

### translations table
```sql
CREATE TABLE translations (
  id TEXT PRIMARY KEY,
  korean_text TEXT NOT NULL,
  english_text TEXT NOT NULL,
  model TEXT DEFAULT 'gemini-flash',
  style TEXT DEFAULT 'casual-work',
  category TEXT,
  embedding TEXT,            -- legacy OpenAI vector, no longer written
  embedding_v2 TEXT,         -- bge-m3 vector (JSON array of 1024 floats)
  embedding_version TEXT,
  had_examples INTEGER,      -- excluded from the exact-match cache when 1
  is_favorite INTEGER DEFAULT 0,
  char_count INTEGER,
  token_count INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

### settings table
```sql
CREATE TABLE settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  default_model TEXT DEFAULT 'gemini-flash',
  default_style TEXT DEFAULT 'casual-work',
  auto_copy INTEGER DEFAULT 0,
  updated_at TEXT
);
```

## Environment Variables

Set these as Cloudflare Workers secrets:
- `GEMINI_API_KEY` - Gemini API key for translation
- `OPENAI_API_KEY` - unused since the bge-m3 switch; still synced by CI until cleaned up

For local development put `GEMINI_API_KEY` in `.dev.vars` (git-ignored).

## Development

### Local Development
```bash
npm install
npm run dev:wrangler  # Worker on :8787 (API, local D1, built frontend)
npm run dev           # Vite on :3000 with hot reload, proxies /api to :8787
```
Run both for frontend work. Workers AI always runs remotely, so `wrangler dev` asks for a
Cloudflare Access login; `npx wrangler dev --local` skips it (similar search then fails).

### Database Migrations
```bash
npm run db:migrate:local  # Apply migrations locally
npm run db:migrate:prod   # Apply migrations to production
```

### Build & Deploy
```bash
npm run build   # Type-check and build the frontend into dist/
npm run deploy  # Deploy to Cloudflare Workers
```

## CI/CD

GitHub Actions workflow (.github/workflows/deploy.yml), on push to main:
- `verify` job (gate): runs lint + tests (`npm run lint`, `npm run test:run`)
- `deploy` job (`needs: verify`, runs only after verify passes): builds the frontend, applies D1 migrations, syncs secrets, deploys to Cloudflare Workers
- Requires GitHub secrets: CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID (plus GEMINI_API_KEY, OPENAI_API_KEY for secret sync)

## Authentication

Uses Cloudflare Access for authentication:
- Email whitelist configuration via Cloudflare Dashboard
- No application-level auth code needed

## Performance Targets

- Translation response: < 3 seconds
- Similar search: < 200ms (1000 items)
- UI responsiveness: < 50ms
- History loading: < 500ms (lazy loading)

## Legacy

The original single HTML file implementation is preserved in the `legacy/` folder for reference.
