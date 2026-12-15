# Deployment

UFC HUB is a standard Next.js app with a database and a background sync. Two shapes work:

| | Single server | Serverless |
|---|---|---|
| Examples | A VM, a container host (Fly.io, Railway, Render), Docker | Vercel (set up, see below), Netlify |
| Database | PostgreSQL (recommended) or embedded PGlite on a persistent volume | PostgreSQL (required) |
| Sync | Internal scheduler (`SYNC_INTERNAL_SCHEDULER=true`) | External cron calling `/api/cron/sync` |
| Rate limits | Exact (one instance) | Per instance (approximate) |

## Before any deployment

1. **PostgreSQL**: any managed PostgreSQL 14+ works (Neon, Supabase, RDS, Cloud SQL). Set `DATABASE_URL`, with `?sslmode=require` if your provider needs TLS.
2. **Migrations**: `npm run build` applies them when `DATABASE_URL` is set, so every deployment migrates before the new version serves traffic; a failed migration fails the build. You can also run `npm run db:migrate` on its own.
3. **Secrets**: set them in the host's secret manager, never in the repository. `.gitignore` excludes every `.env*` file except `.env.example`.

   | Variable | Needed for |
   |---|---|
   | `DATABASE_URL` | Always |
   | `NEXT_PUBLIC_SITE_URL` | Always: calendar links, ICS files, auth redirects and the same-origin check |
   | `CRON_SECRET` | Serverless sync, or triggering a sync by hand |
   | `GEMINI_API_KEY` (or `ANTHROPIC_API_KEY`) | AI analyst |
   | `YOUTUBE_API_KEY` | Video center |
   | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Email sign-in |

   `NEXT_PUBLIC_` variables are compiled into the browser bundle when you build, so set them before `npm run build`.
4. **First data load**: after the first deployment, run every job once (`npm run sync -- --force` against the production `DATABASE_URL`, or call `/api/cron/sync?force=1`). Profiles and the history backfill then fill in over the following hours.

## Single server

```bash
npm ci
npm run build
npm run db:migrate
SYNC_INTERNAL_SCHEDULER=true npm start      # listens on $PORT or 3000
```

- The scheduler starts with the server (`src/instrumentation.ts`) and runs due jobs every minute. Run **one** instance with the scheduler on. If you scale out, turn it off on all but one instance, or turn it off everywhere and use the cron endpoint.
- **Embedded database:** with no `DATABASE_URL` the app stores data in `PGLITE_DIR` (default `.data/pglite`). Put that folder on a persistent volume and run exactly one instance; PGlite allows one process. Fine for a personal deployment; use PostgreSQL for anything public.
- **Reverse proxy:** put the server behind a proxy that terminates TLS and sets `X-Forwarded-For`, overwriting any value the client sent. Per-client rate limits use the first address in that header.
- **Health check:** `GET /api/health` returns 200 with `ok: true` when the database answers, and 503 otherwise.

## Vercel

The repository is set up for Vercel: on Vercel (the platform sets `VERCEL=1`) the in-process scheduler is off by default, the embedded database is never used, and `npm run build` applies migrations to PostgreSQL before building.

1. **Import the repository** in Vercel (framework preset: Next.js; keep the default build command).
2. **Add a database**: project → **Storage** → **Neon** (or any PostgreSQL). The integration sets `DATABASE_URL` (and `POSTGRES_URL`); the app reads either. The build uses the direct connection (`DATABASE_URL_UNPOOLED` / `POSTGRES_URL_NON_POOLING`) for migrations when the integration provides one.
3. **Add environment variables** (project → **Settings** → **Environment Variables**, Production and Preview):

   | Variable | Value |
   |---|---|
   | `CRON_SECRET` | A long random value (`openssl rand -hex 32`). Required for data syncing. |
   | `GEMINI_API_KEY` | AI analyst |
   | `YOUTUBE_API_KEY` | Video center |
   | `NEXT_PUBLIC_SITE_URL` | Optional. Defaults to the production `*.vercel.app` address; set it when you add your own domain. |

4. **Redeploy** (Deployments → ⋯ → Redeploy). Environment variables apply only to new deployments. The build log should show `Database migrated and seeded.`
5. **Check** `https://<your-site>/api/health`. `{"ok":true,…}` means the database is connected. `"error":"database_not_configured"` means `DATABASE_URL` is missing from this deployment; `"database_unavailable"` means it is set but the database cannot be reached (the function log has the driver's message).
6. **Load the data.** The site is empty until the first sync. Either run the GitHub workflow below by hand (Actions → Sync data → Run workflow), or call the endpoint once yourself:

   ```bash
   curl -H "Authorization: Bearer $CRON_SECRET" "https://<your-site>/api/cron/sync?background=1&force=1"
   ```

   A full first sync takes under a minute; fighter profiles then fill in 40 at a time.

### Keeping data fresh

Two schedulers are included; either works, both together are fine (each run does only the jobs that are due):

- **Vercel Cron** (`vercel.json`): once a day, which is all the Hobby plan allows. Vercel sends `Authorization: Bearer <CRON_SECRET>` automatically.
- **GitHub Actions** (`.github/workflows/sync.yml`): every 30 minutes. Add the same value as a repository secret: GitHub → repository **Settings** → **Secrets and variables** → **Actions** → **New repository secret** → name `CRON_SECRET`. If the site moves to another address, add a repository variable `SITE_URL`. The workflow calls `/api/cron/sync?background=1`, which answers immediately and finishes the work on Vercel, so each run uses only seconds of Actions time. GitHub pauses scheduled workflows in repositories with no activity for 60 days; re-enable it on the Actions tab.

Live cards refresh only as often as the scheduler calls (30 minutes with the workflow). For minute-by-minute updates during events, use a scheduler that can call every 2–5 minutes (Vercel Pro cron, or an external cron service).

If a time limit cuts a sync run short, whatever it already saved stays (each event, card and profile is written on its own), nothing stored is deleted, and the next call picks up the rest. The sync route allows 300 seconds and the AI analyst route 120 seconds (`maxDuration`); a Gemini Flash analysis takes about 15–20 seconds.

### Other serverless hosts

Use PostgreSQL, set `SYNC_INTERNAL_SCHEDULER=false`, run `npm run db:migrate` during deployment (or set `DB_AUTO_MIGRATE=true`), set `CRON_SECRET`, and call `/api/cron/sync` on a schedule.

## Accounts

If you use Supabase sign-in, set the Supabase project's **Site URL** to `NEXT_PUBLIC_SITE_URL` and add `<NEXT_PUBLIC_SITE_URL>/api/auth/callback` to the allowed redirect URLs (see [SETUP.md](SETUP.md#accounts-optional)).

## Security

Already in place:

- Secrets are read only in server code (`server-only` imports). Only `NEXT_PUBLIC_*` values reach the browser.
- Response headers on every route: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: SAMEORIGIN`, `Permissions-Policy` (camera, microphone and geolocation off). The `X-Powered-By` header is removed.
- State-changing endpoints check the `Origin` header. The guest cookie is HTTP-only and `SameSite=Lax`, and `Secure` in production.
- `/api/cron/sync` compares the bearer token in constant time and is disabled while `CRON_SECRET` is empty.
- Request bodies are validated with zod; unknown fields are rejected on the analyst endpoint.
- Source URLs are redacted before they are logged or shown, and API keys travel in headers.

Add at the proxy or platform:

- `Strict-Transport-Security` once the site is HTTPS only.
- A `Content-Security-Policy` suited to your host. The app loads images from ESPN's CDN (`a.espncdn.com`) and YouTube (`i.ytimg.com`), and frames from `www.youtube-nocookie.com`; Next.js needs inline scripts or nonces.
- A shared rate-limit store (for example Redis) if you run many instances and need exact limits. See [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md).

## Operations

- **Monitoring:** `/api/health` for uptime; the `/sources` page and `npm run db:stats` for sync status. Sync failures are logged with a `[sync]` prefix and analyst failures with `[analyst]`.
- **Backups:** back up the PostgreSQL database. Synced data can be rebuilt from the sources, but favorites, preferences, notifications and stored analyses cannot.
- **Upgrades:** `npm ci && npm run build && npm run db:migrate`, then restart.
