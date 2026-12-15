# Testing

```bash
npm run typecheck   # TypeScript, no emit
npm test            # unit tests (Vitest)
npm run test:e2e    # end-to-end tests (Playwright)
```

## Unit tests (Vitest)

`tests/unit/`, run in Node with no network and no database. Provider parsers run against saved responses in `tests/fixtures/`.

| File | Covers |
|---|---|
| `providers.test.ts` | ESPN status and method mapping; fight card parser (segments, bout order, results, methods, per-fight statistics, ESPN clips without embedding); scoreboard and athlete parsers; career statistics with unavailable values left null; ESPN news and MMA Fighting feed parsers; YouTube video mapping (embeddable flag, ISO durations); Wikipedia rankings parser on the trimmed article (release date, pound-for-pound, every division with champions, tied ranks) |
| `robots.test.ts` | RFC 9309 rules: group selection, longest match, `Allow` on ties, empty `Disallow`, missing vs unreachable robots.txt, product token; the real YouTube and Wikipedia rules; credential redaction in URLs and errors |
| `fighter-metrics.test.ts` | Current streak, last N bouts, comparison edges (lower-is-better and neutral metrics, no edge on missing data), bar scaling, opponent quality over matched opponents only |
| `analyst.test.ts` | Guardrails (probability clamp, confidence cap, citation filter, no mutation); facts sent to the model exclude images and ids; facts hash stability; output schema conversion and fact-key enforcement; Gemini JSON schema, response parsing (thought parts, stop reasons) and error mapping; Claude fallback parameters only for models that accept them |
| `lib.test.ts` | en/ar message catalogues have the same keys, placeholders and no empty strings; ICS escaping, line folding, events and calendars; Google Calendar links; Asia/Riyadh formatting, digits, countdowns, ages and heights; month and week grid arithmetic; news and video classification; text helpers |

`server-only` is aliased to a stub in `vitest.config.ts` so server modules can be imported in tests.

### Fixtures

| Fixture | Source |
|---|---|
| `espn-scoreboard.json`, `espn-fightcenter.json`, `espn-athlete.json`, `espn-athlete-stats.json`, `espn-news.json` | ESPN endpoints listed in [DATA_SOURCES.md](DATA_SOURCES.md#espn) |
| `wikipedia-rankings-article.html` | `en.wikipedia.org/wiki/UFC_rankings`, trimmed to the rankings sections (CC BY-SA 4.0) |
| `mmafighting-feed.xml` | MMA Fighting RSS feed |

When a source changes its format, save a fresh response over the fixture, run `npm test`, and fix the parser until the assertions pass again. Do not edit fixtures by hand to make a test pass.

## End-to-end tests (Playwright)

`tests/e2e/app.spec.ts` runs every test in two projects: **desktop** (Desktop Chrome) and **mobile** (Pixel 7). The tests run against a production build with real synced data, so sync before the first run:

```bash
npm run sync -- --force   # with the server stopped (embedded database)
npm run build
npm run test:e2e          # starts `next start` on port 3100, or reuses a server already there
```

To test a server you started yourself:

```bash
E2E_NO_SERVER=1 E2E_PORT=3100 npm run test:e2e
```

If Chromium is not installed: `npx playwright install chromium`.

What the suite checks:

- **Localization and layout:** `lang`/`dir` attributes (English LTR, Arabic RTL); the sidebar sits on the correct side for each language (desktop only, so this test is skipped on mobile); the language switcher keeps the current page; every main page returns 200 in both languages with **no horizontal overflow**, on desktop and mobile; unknown pages return a real 404.
- **Events:** the events list leads to a card with fights; the calendar feed is valid iCalendar; results filter by method.
- **Fighters:** a profile shows the professional record; a comparison shows both fighters; a guest can follow a fighter, see it in My HUB, and unfollow it again (the test cleans up after itself).
- **Media:** no YouTube iframe exists before the visitor presses play, and the iframe uses `youtube-nocookie.com` after (skipped if no embeddable video is stored); news items carry a confirmation label.
- **Search and analyst:** global search finds fighters; the analyst page shows the facts section and either the Generate button or the "not configured" notice; `/api/analyst` rejects cross-origin requests.
- **Health:** `/api/health` reports `ok: true`.

The e2e tests never call an AI provider: they pass with or without `GEMINI_API_KEY` / `ANTHROPIC_API_KEY` and never press Generate.

Traces are off by default (`--trace off`); to debug a failure, run that test again with `--trace on` and open the trace with `npx playwright show-trace`.

## Manual checks before a release

- `/en/sources`: every source has a recent successful sync and no unexpected errors.
- One event page and the live center during an event week, in both languages.
- With a real `GEMINI_API_KEY`: generate one analysis in each language and check the facts table, the prediction card and the footer (model, generated time).
- Browser notifications: enable them in Settings and confirm the browser asks for permission first.
