# UFC HUB

A bilingual (Arabic / English) UFC fan platform: events and fight cards, live results, a results database, fighter profiles and statistics, rankings, comparisons, official videos, news, a calendar, personal favorites and notifications, and an AI fight analyst that keeps facts separate from interpretation.

Arabic is right-to-left, English is left-to-right, and all times are shown in Saudi Arabia time (Asia/Riyadh, UTC+3).

**Data policy:** the app shows only data it has synced from a named source, labels where it came from and how fresh it is, and shows an honest empty state when something is missing. It never invents statistics, results or matchups, never presents a report as confirmed, and never shows a placeholder video player. See [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md).

## Features

| Area | What it does |
|---|---|
| Home | Next event with countdown and main-event face-off, live banner, upcoming cards, latest results, highlights, trending fighters, champions, news, your favorites and recently viewed. |
| Events | Upcoming and past events with search and date filters, status labels (scheduled, live, completed, cancelled, postponed), save, add to Google Calendar, ICS download. |
| Event detail | Full card by segment with start times in Riyadh time, results and per-fight statistics when published, related videos and news. |
| Live center | Round-by-round status and results from the source with the last update time, auto-refresh, and a plain statement of what "live" means here (the data lags the broadcast). |
| Results | Searchable database of completed bouts, filterable by fighter, division, event, date range and method, with sorting and pagination. |
| Fighters | Directory with search and filters; profiles with record, finishes, physicals, career statistics (only those the source publishes), streak, last five, career timeline, videos and news. |
| Rankings | Pound-for-pound and every division, champions and interim champions, movement since the previous release, ties. |
| Compare | Two fighters side by side: physicals, record, win rate, streak, recent form, opponent quality, statistic bars, previous meetings. |
| AI analyst | Pick an upcoming bout or any two fighters. Facts come from the database; Google Gemini (or Claude) writes styles, strengths, weaknesses, advantages, tactics, a prediction with confidence, and what is uncertain. Optional. |
| Videos | Official UFC YouTube uploads by category, embedded with YouTube's privacy-enhanced player only after you press play. |
| News | Categorized news with official / confirmed / report / coverage labels. |
| Calendar | Month and week views, agenda, subscribe (webcal/ICS) and export. |
| My HUB | Followed fighters, saved events, fight watchlist, favorite divisions, recently viewed. Works as a guest; optional email sign-in keeps it across devices. |
| Notifications | Opt-in only: event reminders, bookings for followed fighters, cancellations, results, announcements; browser notifications only after the browser grants permission. |
| Search | One box for fighters, events, fights, videos and news. |
| Data sources | Every source with license, last successful sync, failures and recent sync runs. |

## Quick start

Requirements: Node.js 20.9+ (22 LTS recommended) and npm.

```bash
npm install
npm run dev
```

Open http://localhost:3000. With no configuration the app uses an embedded PostgreSQL database (PGlite, stored in `.data/`), creates the schema on first start and begins syncing public data in the background. The first events appear within about a minute; fighter profiles and statistics fill in over the following hours (the sync is deliberately slow to be polite to the sources).

To load data before starting the server:

```bash
npm run sync -- --force     # all jobs now
npm run dev
```

The embedded database allows one process at a time, so stop the server before running `npm run sync`. With PostgreSQL (`DATABASE_URL`) both can run together.

Optional features are switched on by environment variables. Copy `.env.example` to `.env.local` and fill in what you need:

- `GEMINI_API_KEY` (or `ANTHROPIC_API_KEY`): the AI analyst ([docs/AI_ANALYST.md](docs/AI_ANALYST.md))
- `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`: email sign-in
- `YOUTUBE_API_KEY`: the video center (official UFC channel via the YouTube Data API)
- `DATABASE_URL`: PostgreSQL instead of the embedded database

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` | TypeScript |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | End-to-end tests (Playwright, desktop and mobile, English and Arabic) |
| `npm run sync` | Run due sync jobs (`--force`, job names, or `--backfill <year>`) |
| `npm run db:migrate` | Apply migrations in `./drizzle` |
| `npm run db:generate` | Create a migration after editing `src/lib/db/schema.ts` |
| `npm run db:stats` | Row counts, upcoming events and recent sync runs |

## Project layout

```
src/
  app/[locale]/        pages (en, ar); app/api/ route handlers
  components/          UI by area (events, fighters, media, analyst, personal, layout, ui)
  i18n/, messages/     next-intl routing and the en/ar message catalogues
  lib/
    providers/         source adapters (ESPN, Wikipedia, YouTube, news feeds), polite HTTP client, robots.txt checks
    sync/              jobs, scheduler, change detection, notifications, on-demand refresh
    data/              read queries used by pages
    ai/                analyst facts builder, Gemini and Claude integrations
    db/                Drizzle schema and client (PostgreSQL or embedded PGlite)
    user/              guest sessions, Supabase auth, personal data
drizzle/               SQL migrations
scripts/               CLI: sync, migrate, stats
tests/unit, tests/e2e  Vitest and Playwright suites
docs/                  setup, sources, API, analyst, testing, deployment, limitations
```

## Documentation

- [Setup](docs/SETUP.md): local development, configuration, database, accounts
- [Data sources](docs/DATA_SOURCES.md): what comes from where, terms, freshness, and what is deliberately not used
- [API and integrations](docs/API.md): provider architecture, sync jobs, and the app's HTTP endpoints
- [AI analyst](docs/AI_ANALYST.md): configuration, safeguards and cost controls
- [Testing](docs/TESTING.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Known limitations](docs/KNOWN_LIMITATIONS.md)

## Not affiliated

UFC HUB is an independent fan project. It is not affiliated with, endorsed by or sponsored by UFC, TKO Group, ESPN or any data source. Trademarks belong to their owners. Fighter images are loaded from the source's CDN, not copied; videos play in the publisher's own player.
