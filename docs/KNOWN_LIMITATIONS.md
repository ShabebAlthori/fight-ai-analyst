# Known limitations

What UFC HUB does not do, does only approximately, or has not been verified, and what would fix each one.

## Data

- **ESPN's endpoints are undocumented.** They can change shape or disappear without notice. Responses are validated, so a change shows up as skipped items and errors on `/sources` rather than wrong data, but the parser then needs updating. Their use is also subject to ESPN's terms: a commercial deployment should license a feed. See [DATA_SOURCES.md](DATA_SOURCES.md#espn).
- **"Listed" is not "officially confirmed".** ESPN lists some bouts before the UFC announces them. The app labels bouts "Listed by source" and says so on event pages, but it cannot tell an officially announced bout from a reported one, because ESPN does not mark the difference. A licensed or official feed would allow `official` / `reported` labels per bout (the schema already supports them).
- **Some statistics are not available.** ESPN does not publish strikes absorbed per minute, striking defense or takedown defense for most fighters. Those rows show "not available" in profiles and comparisons, and the analyst is told they are missing.
- **Rankings come from Wikipedia**, which mirrors the official UFC rankings by hand and can lag a release by hours. A name that cannot be matched to exactly one fighter stays unlinked (plain text, no profile link).
- **News labels are a keyword heuristic.** "Report" and "Confirmed" describe how a headline is worded, not whether the claim is true.
- **News and names are not translated.** The news sources publish in English, so Arabic pages show English headlines. Fighter and event names stay in Latin script, kept readable inside Arabic text with `<bdi>`, and search matches Latin spellings only. Interface text, divisions, methods, dates and the AI analysis are in Arabic.
- **Live means "a few minutes behind".** The live job polls every 2 minutes and ESPN itself trails the broadcast; the live center says so. There is no round-by-round scoring or real-time strike data.
- **History depth.** Event listings and full cards go back to `SYNC_HISTORY_FROM_YEAR` (default: last year), filled in gradually. Older events load with `npm run sync -- --backfill <year>`. Fighter profiles include each fighter's complete fight history regardless.
- **Images are hot-linked** from ESPN's CDN and YouTube. If a source changes or blocks an image URL, the image area stays blank (the layout does not break). Fighters with no photo at all show their initials.
- **One time zone.** All times are shown in Asia/Riyadh (UTC+3). There is no per-visitor time zone setting; calendar exports carry UTC times, so calendar apps convert them correctly.

## Videos

- **A YouTube Data API key is required.** youtube.com's robots.txt disallows the keyless channel feed, so without `YOUTUBE_API_KEY` no videos are synced and the video center says videos are not configured. Videos already stored stay visible.
- Only the official UFC channel is listed by default (`YOUTUBE_CHANNEL_IDS`), with the latest 100 uploads per sync. Video categories come from title keywords.

## AI analyst

- **Gemini was tested live** (English and Arabic analyses of a real bout, about 15 seconds each, every quoted number checked against the facts panel; an invalid key returns `upstream_auth`). **The Claude path was not run live**, because no Anthropic key was available; it compiles against the SDK and its invalid-key error was checked.
- The model may describe the facts loosely (for example calling a fighter "vulnerable to counter-finishes" from two KO losses). Numbers it cites are shown from the database beside its text, so readers can check them, but its wording is not verified.
- The analysis can only be as good as the facts: fighters with few UFC bouts or no synced statistics get a "limited data" warning and capped confidence.
- Predictions are entertainment, not betting advice, and the app says so.

## Personalization and notifications

- **No push notifications.** Notifications are created in the database and shown in the app. Browser notifications appear only while a UFC HUB tab is open (the page checks once a minute), and only after the visitor enables them and the browser grants permission. Web Push (with a service worker and VAPID keys) or email would be needed for notifications while the site is closed.
- **Guest data lives in one browser.** Without Supabase sign-in, favorites and preferences are tied to an anonymous cookie; clearing cookies or switching devices loses them. With sign-in, guest data is merged into the account.

## Infrastructure

- **Rate limits are in memory, per instance.** The API limits, the analyst cost ceilings, the on-demand profile throttle and the robots.txt cache are kept in process memory. On serverless or multi-instance deployments they apply per instance, so the real ceilings are higher. A shared store (for example Redis) would make them exact.
- **Client identity for rate limits comes from `X-Forwarded-For`.** Behind a proxy that sets this header (Vercel, most load balancers) that is correct; exposed directly, a client could vary the header to dodge per-client limits. Run behind a proxy (see [DEPLOYMENT.md](DEPLOYMENT.md#single-server)).
- **The embedded database is single-process.** PGlite cannot be shared by the web server and the CLI at the same time, or by several instances. Use PostgreSQL for anything beyond local use.
- **No Content-Security-Policy is set by the app.** Add one at the proxy or platform (see [DEPLOYMENT.md](DEPLOYMENT.md#security)).

## Testing

- End-to-end tests run against real synced data. If a source is down, or between seasons when there are no upcoming events, some assertions can fail for reasons outside the code.
- The e2e suite runs Chromium only (desktop and Pixel 7 profiles). Safari and Firefox have not been tested.
- Not covered by automated tests: Supabase sign-in, a real AI generation, and the YouTube Data API sync with a real key. The last two were run by hand: Gemini analyses in both languages, and 100 YouTube uploads synced, all with durations and embeddable.
- In the development environment the MMA Fighting feed returned HTTP 403 (the network blocked it). Its parser is tested against a saved feed, but live fetching was not observed.
