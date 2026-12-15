# API and integrations

This page covers how data gets into the app (providers, the HTTP client, sync jobs) and the app's own HTTP endpoints. For what each source is and its terms, see [DATA_SOURCES.md](DATA_SOURCES.md).

## Architecture

```
 sources ──► providers ──► sync jobs ──► database ──► pages / API routes
 (ESPN,      (fetch +       (schedule,     (Drizzle,      (server components
  Wikipedia,  validate +     upsert,        PostgreSQL     read the DB only;
  YouTube,    normalize)     dedupe,        or PGlite)     no page calls a
  news)                      change log)                   source directly)
```

- **Pages never call a source.** They read the database, so a slow or failing source cannot break a page; it only makes data older, and the freshness label says so.
- **Providers** (`src/lib/providers/`) fetch one source each, validate the response and return normalized objects (`src/lib/providers/types.ts`). They know nothing about the database.
- **Sync jobs** (`src/lib/sync/jobs.ts`) call providers, write to the database and record each run in `sync_logs`. The runner (`src/lib/sync/runner.ts`) decides which jobs are due and runs them one at a time.
- **Change detection** (`src/lib/sync/upsert.ts`) compares each fight with what is stored and emits change events (`fight_added`, `fight_cancelled`, `fight_postponed`, `result_added`). The notification engine turns them into notifications for people who opted in.

### Validation

- ESPN responses are parsed with zod schemas (`src/lib/providers/espn/parse.ts`). An item that fails validation is skipped and counted in the run's parse report. It is not guessed at.
- A rankings parse with fewer than 50 entries is treated as a failure: the previous snapshot stays and the run is logged as an error.
- A season listing never overwrites the full card of an event that is already stored in full.
- A bout that disappears from the published card of an upcoming event is marked `cancelled` with the note `removed_from_card`. It is never silently deleted.

### Deduplication

| Data | Key |
|---|---|
| Events, fights, fighters, venues | `(source, external_id)`, unique |
| Fighter history | `(fighter_id, external_fight_id)` |
| Per-fight statistics | `(fight_id, fighter_id)` |
| Ranking snapshots | `(source_id, content_hash)`: an unchanged release is not stored twice |
| Videos | `(provider, external_id)` |
| News | `url` |
| Notifications | `(user_id, dedupe_key)`: one reminder per event per person, and so on |
| AI analyses | `(input_hash, locale, model)` |

Rankings rows are linked to fighters by normalized name. An ambiguous name prefers the fighter with a synced profile; a name with no match stays unlinked and is shown as plain text.

## HTTP client

`src/lib/providers/http.ts` (`fetchJson`, `fetchText`) is the only way providers reach the network:

| Behaviour | Value |
|---|---|
| robots.txt | Checked before every request (below) |
| User-Agent | `SYNC_USER_AGENT`, default `UFCHub/1.0` |
| Concurrency | At most 2 requests in flight per host |
| Spacing | At least 250 ms between request starts per host |
| Timeout | 20 s per attempt |
| Retries | Up to 3 on 429, 5xx and network errors; exponential backoff (0.5 s, 1 s, 2 s, up to 8 s, with jitter); `Retry-After` is honoured up to 30 s |
| No retry | Other 4xx responses fail at once |
| Secrets | Query parameters named `key`, `api_key`, `access_token`, `token`, `sig` and `signature` are redacted from error messages and logged URLs; the YouTube key is sent in a header anyway |

### robots.txt

`src/lib/providers/robots.ts` implements RFC 9309:

- The group for the product token of the User-Agent (`ufchub`) is used if present, otherwise `*`.
- The longest matching rule wins; on a tie `Allow` wins. `*` and `$` wildcards are supported. An empty `Disallow:` allows everything. `/robots.txt` itself is always allowed.
- **2xx:** rules are parsed and cached for 24 hours per origin.
- **4xx other than 429:** treated as "no robots.txt" (allow all), as §2.3.1.3 specifies.
- **429, 5xx or network error:** treated as "disallow all" for 10 minutes, then retried.
- A disallowed URL throws `RobotsDisallowedError`. The job fails with "Blocked by robots.txt" in `sync_logs` and on `/sources`.

## Sync jobs

The runner checks every minute (internal scheduler) or whenever `/api/cron/sync` is called, and runs each job whose interval has passed since its last success. After a failure the job is retried no sooner than a fifth of its interval later. Jobs run one at a time, and a second runner call while one is running returns `{ "skipped": true }`.

| Job | Interval | What it does |
|---|---|---|
| `seasons` | 6 h | Event listings for this year and next (ESPN scoreboard). New and changed events. |
| `cards` | 60 min | Full cards for events from 10 days ago to 120 days ahead: bouts, order, segments, records, results, per-fight statistics. |
| `live` | 2 min | Cards for events that are live or start within 3 hours before or 9 hours after now. Does nothing otherwise. |
| `rankings` | 12 h | Wikipedia rankings; stores a new snapshot only if the content changed, then links names to fighters. |
| `profiles` | 2 h | Up to 40 profiles per run of fighters on a card from 2 days ago to 90 days ahead or in the rankings, whose profile was never synced or is older than 3 days (never-synced first): bio, physicals, record, career statistics, full fight history, related ESPN clips. |
| `videos` | 60 min | Latest 100 uploads of each `YOUTUBE_CHANNEL_IDS` channel with duration and embeddability. Skipped without `YOUTUBE_API_KEY`. |
| `news` | 30 min | ESPN MMA news and MMA Fighting RSS; links items to fighters and events named in them. |
| `backfill` | 20 min | One missing season listing back to `SYNC_HISTORY_FROM_YEAR` per run; then upgrades 8 past events per run from listing detail to full cards. |
| `notifications` | 5 min | Event reminders (each person's lead time) and other time-based notifications. |

**On-demand profile sync:** opening a fighter, comparison or analyst page for a fighter whose profile was never synced queues that profile after the response is sent (`next/server` `after()`). Each fighter is limited to once per 30 minutes, and the whole server to 6 per minute, so visitors cannot make the app hammer a source.

**CLI:** `npm run sync` runs due jobs; `--force` runs every job; naming jobs (`npm run sync -- cards news`) forces those; `--backfill <year>` loads listings from that year and upgrades up to 60 cards. `npm run db:stats` prints row counts and recent runs.

## Adding a provider

1. Add a module in `src/lib/providers/` that fetches with `fetchJson` / `fetchText` (so robots.txt, rate limits and retries apply) and returns the normalized types from `types.ts`. Validate the response with zod and skip what does not validate.
2. Add the source to `SOURCES` in `src/lib/db/seed.ts` with its homepage, whether it is official, and a license note. It appears on `/sources` automatically.
3. Call it from a job in `src/lib/sync/jobs.ts` wrapped in `withSyncLog(db, sourceId, job, fn)` and register the job and its interval in `runner.ts`.
4. Add a parser test with a saved fixture in `tests/fixtures/`.

Before adding a source, read its robots.txt and terms. If either forbids automated access, do not add it; look for a licensed feed instead.

## App endpoints

All endpoints return JSON unless noted. Errors look like `{ "error": "<code>" }` with a matching status. Personal endpoints work for guests (anonymous `ufchub_uid` cookie) and signed-in users alike. State-changing requests must come from the same origin (`Origin` header check, on top of `SameSite=Lax` cookies). Rate limits are per client IP and per server instance.

| Method and path | Purpose | Notes |
|---|---|---|
| `GET /api/search?q=&limit=` | Global search: fighters, events, fights, videos, news | `q` up to 80 chars, `limit` 1–20 per type (default 6); 120/min |
| `GET /api/fighters/search?q=` | Fighter picker for compare and analyst | |
| `GET /api/live` | Current live or next-up card with statuses and results | Polled by the live center |
| `GET /api/events/{id}/ics?locale=en\|ar` | One event as an iCalendar file | `text/calendar` |
| `GET /api/calendar.ics?locale=en\|ar` | Upcoming events feed for calendar subscription | `text/calendar`; 60/min |
| `GET /api/me/favorites` | The visitor's followed fighters and saved events and fights | |
| `POST /api/me/favorites` | `{ entityType: "fighter"\|"event"\|"fight", entityId, on }` | 60/min |
| `POST /api/me/watchlist` | Add or remove a fight from the watchlist | 60/min |
| `POST /api/me/recent` / `DELETE /api/me/recent` | Record a viewed page / clear recently viewed | 60/min |
| `GET /api/me/preferences` / `PATCH /api/me/preferences` | Language, favorite divisions, notification opt-ins and reminder lead time | 60/min |
| `GET /api/me/notifications?unread=1` / `POST /api/me/notifications` | List / mark read | 60/min |
| `POST /api/analyst` | Generate or fetch an AI analysis | See [AI_ANALYST.md](AI_ANALYST.md#http-api) |
| `GET\|POST /api/cron/sync?jobs=&force=1` | Run due sync jobs | Requires `Authorization: Bearer $CRON_SECRET`; 503 if no secret is set; up to 300 s |
| `GET /api/health` | `{ ok, syncRunning, sources[] }` with each source's last success and attempt | 503 if the database is unreachable |
| `GET /api/auth/callback` | Supabase email-link callback | Only with Supabase configured |
| `POST /api/auth/signout` | Sign out | Same-origin only |

Example, run two jobs now on a deployed server:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" "https://your-site.example/api/cron/sync?jobs=cards,live&force=1"
```
