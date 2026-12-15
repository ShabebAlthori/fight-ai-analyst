# Setup

## Requirements

- Node.js 20.9 or newer (22 LTS recommended), npm
- Optional: PostgreSQL 14+ (otherwise the embedded PGlite database is used)
- Optional: Chromium for end-to-end tests (`npx playwright install chromium`)

## Local development

```bash
npm install
cp .env.example .env.local   # optional; every variable has a working default
npm run dev
```

On first start the server:

1. opens the embedded database in `.data/pglite` (or connects to `DATABASE_URL`),
2. applies the migrations in `./drizzle` (automatic for the embedded database),
3. starts the in-process sync scheduler, which runs due jobs every minute.

A fresh database fills in this order: this year's and next year's event listings and the rankings (first minute), full fight cards for active events, official videos and news, then fighter profiles in batches of 40 every two hours, and older seasons back to `SYNC_HISTORY_FROM_YEAR`. Opening a fighter, comparison or analyst page for a fighter with no synced profile queues that profile right away.

### Running a sync by hand

The CLI scripts read `.env`, `.env.local` and the other `.env` files the same way the Next.js server does.

```bash
npm run sync                     # jobs that are due
npm run sync -- --force          # every job now
npm run sync -- cards rankings   # specific jobs (always forced)
npm run sync -- --backfill 2018  # season listings from 2018, then upgrade up to 60 cards
npm run db:stats                 # what is in the database
```

Jobs: `seasons`, `cards`, `live`, `rankings`, `profiles`, `videos`, `news`, `backfill`, `notifications`. See [API.md](API.md#sync-jobs) for what each does.

**Embedded database caveat:** PGlite allows a single process. Stop `npm run dev` / `npm start` before `npm run sync`, or trigger a sync on the running server with `/api/cron/sync` (needs `CRON_SECRET`):

```bash
curl -H "Authorization: Bearer $CRON_SECRET" "http://localhost:3000/api/cron/sync?force=1"
```

## Configuration

All variables are documented in [`.env.example`](../.env.example). Summary:

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | empty → embedded | PostgreSQL connection string (`POSTGRES_URL` is also accepted) |
| `PGLITE_DIR` | `.data/pglite` | Embedded database folder |
| `DB_AUTO_MIGRATE` | true for embedded, false for PostgreSQL | Apply migrations on connect |
| `SYNC_INTERNAL_SCHEDULER` | `true` (`false` on Vercel) | Run sync jobs inside the web server |
| `CRON_SECRET` | empty → endpoint off | Bearer token for `/api/cron/sync` |
| `SYNC_HISTORY_FROM_YEAR` | last year | Oldest season the backfill loads |
| `SYNC_USER_AGENT` | `UFCHub/1.0` | User-Agent sent to sources |
| `GEMINI_API_KEY` | empty | Google Gemini API key for the analyst (server only) |
| `GEMINI_MODEL` | `gemini-3.5-flash` | Gemini model for analyses |
| `ANTHROPIC_API_KEY` | empty | Claude API key, alternative to Gemini (server only) |
| `ANTHROPIC_MODEL` | `claude-opus-5-5` | Claude model for analyses |
| `ANTHROPIC_EFFORT` | `medium` | Claude reasoning effort |
| `ANALYST_PROVIDER` | empty → Gemini if its key is set | `gemini` or `anthropic` when both keys are set |
| `YOUTUBE_API_KEY` | empty → video center off | YouTube Data API v3 (the keyless RSS feed is disallowed by robots.txt) |
| `YOUTUBE_CHANNEL_IDS` | official UFC channel | Channels to list |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | empty → guest only | Email sign-in |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` | Base URL for calendar links and auth redirects |

Secrets (`GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `YOUTUBE_API_KEY`, `CRON_SECRET`, `DATABASE_URL`) are read only in server code (`src/lib/env.ts` imports `server-only`, so a client import fails the build). Only variables prefixed `NEXT_PUBLIC_` reach the browser, and the Supabase anon key is public by design.

## Database

The schema lives in `src/lib/db/schema.ts` (Drizzle ORM); migrations are in `./drizzle`.

```bash
# after changing the schema
npm run db:generate   # writes a new SQL migration
npm run db:migrate    # applies pending migrations
```

Using PostgreSQL locally:

```bash
createdb ufchub
echo 'DATABASE_URL=postgres://localhost:5432/ufchub' >> .env.local
npm run db:migrate
npm run sync -- --force
npm run dev
```

Main tables: `events`, `venues`, `fights`, `fight_results`, `fight_statistics`, `fighters`, `fighter_records`, `fighter_stats`, `fighter_history`, `ranking_snapshots`, `rankings`, `videos`, `news_articles` (plus link tables to fighters and events), `weight_divisions`, `data_sources`, `sync_logs`, `users`, `user_preferences`, `favorites` (fighters and events; favorite divisions live in `user_preferences`), `watchlist`, `recently_viewed`, `notifications`, and `ai_analyses`.

## Accounts (optional)

Without Supabase, every visitor is a guest: an anonymous, HTTP-only cookie (`ufchub_uid`) identifies their favorites and preferences in this database. With Supabase, visitors can sign in with an email link; signing in merges the guest data into the account.

1. Create a Supabase project. In **Authentication → URL Configuration**, set the Site URL to `NEXT_PUBLIC_SITE_URL` and add `<site>/api/auth/callback` to the redirect URLs.
2. Enable the **Email** provider (magic link).
3. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` from **Project Settings → API**. Do not use the service-role key.

Supabase is used only for authentication; all app data stays in this app's database, keyed by the Supabase user id.

## AI analyst (optional)

See [AI_ANALYST.md](AI_ANALYST.md).

## Troubleshooting

- **`The embedded database at … is in use by process …`**: another server or `npm run sync` has `.data/pglite` open. Stop that process, or use `/api/cron/sync`. A lock left by a process that has exited is ignored automatically.
- **No events after a few minutes**: check `/en/sources` (status per source) or `npm run db:stats`. A 403 from a source usually means the network blocks it or the User-Agent was changed to something containing "bot".
- **Fighter shows "Full profile not synced yet"**: the profile is queued; reload in a minute. The page uses the record printed on the fight card until then.
