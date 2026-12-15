# Data sources

UFC HUB has no data of its own. Everything it shows was read from one of the sources below, stored with the source's id and the time it was fetched, and shown with that provenance. The **Data sources** page in the app (`/en/sources`, `/ar/sources`) shows the same list with live status: last successful sync, last attempt, the latest error and recent sync runs.

## Rules the app follows

- **No invented data.** If a source does not publish a value (a statistic, a reach, a result), the app shows "not available" or hides the row. Missing values are never shown as zero, and the AI analyst is told that missing is not zero.
- **Failures are visible, not papered over.** When a sync fails, the previously stored data stays in place with its original timestamp, the freshness label turns amber once it is older than expected, and `/sources` shows the error. Nothing is filled in from another source or generated.
- **Reports are not presented as confirmed.** Fight bookings carry a confirmation level and news items a confirmation label (see below).
- **robots.txt is checked before every request** (RFC 9309), and each host gets at most two concurrent requests with at least 250 ms between request starts. See [API.md](API.md#http-client).
- **Media is linked or embedded, never copied.** Fighter photos load from ESPN's image CDN in the visitor's browser; videos play in YouTube's own embedded player (privacy-enhanced `youtube-nocookie.com`) and only after the visitor presses play. Nothing is downloaded or re-hosted.

## Sources in use

| Source | Used for | Official? | Access | Refresh |
|---|---|---|---|---|
| ESPN MMA data | Events, fight cards, live status, results, per-fight statistics, fighter profiles, career statistics, fight history | No | Public JSON endpoints, no key | Listings every 6 h, active cards hourly, live cards every 2 min, 40 profiles every 2 h |
| Wikipedia, "UFC rankings" article | Media rankings, pound-for-pound, champions and interim champions | No (mirror of the official UFC rankings) | Article HTML, no key | Every 12 h |
| YouTube Data API v3 | Official UFC channel uploads | Yes (UFC's own channel) | API key (`YOUTUBE_API_KEY`) | Hourly |
| ESPN MMA news | News headlines and summaries | No | Public JSON endpoint, no key | Every 30 min |
| MMA Fighting | News headlines and summaries | No | Public RSS feed | Every 30 min |

### ESPN

Endpoints (all `GET`, JSON):

| Purpose | URL |
|---|---|
| Season listing | `https://site.api.espn.com/apis/site/v2/sports/mma/ufc/scoreboard?dates=<year>` |
| Fight card, results, per-fight statistics | `https://site.web.api.espn.com/apis/common/v3/sports/mma/ufc/fightcenter/<eventId>` |
| Fighter profile and fight history | `https://site.web.api.espn.com/apis/common/v3/sports/mma/athletes/<athleteId>` |
| Career statistics | `https://sports.core.api.espn.com/v2/sports/mma/athletes/<athleteId>/statistics` |
| News | `https://site.api.espn.com/apis/site/v2/sports/mma/ufc/news?limit=50` |

- **Terms:** these endpoints are public but undocumented, and using them is subject to the [ESPN Terms of Use](https://disneytermsofuse.com/). They suit a personal or non-commercial fan project. A commercial deployment should license a data feed (for example from a sports data provider) and add it as a provider; see [API.md](API.md#adding-a-provider).
- **robots.txt:** all three API hosts answer `/robots.txt` with HTTP 403. Under RFC 9309 §2.3.1.3 an "unavailable" robots.txt (4xx other than 429) places no restrictions, so the app fetches them. If one of them starts serving rules, the client obeys them on the next cache refresh (24 h).
- **User-Agent:** `UFCHub/1.0` by default. ESPN rejects user agents containing "bot".
- **What "listed" means:** ESPN shows bouts on a card before the UFC has always confirmed them, so fights from ESPN have the confirmation level `listed` ("Listed by source"), and the event page says so. Bouts ESPN marks as cancelled or postponed keep that status and are labeled; an event where every bout is cancelled or postponed is marked the same way.
- **Video clips:** profile and card responses include short ESPN clips. The app lists them with their thumbnail and links to espn.com; it does not embed them (they are region-restricted) and never copies them.
- **Statistics:** career statistics (striking accuracy, takedown accuracy, strikes landed per minute, and others) appear only when ESPN's statistics endpoint returns them for that fighter. Several common metrics (strikes absorbed per minute, striking defense, takedown defense) are not in ESPN's data, so the app does not show them.

### Wikipedia: UFC rankings

- **URL:** `https://en.wikipedia.org/wiki/UFC_rankings` (the article page). The app parses the media-rankings tables, the pound-for-pound tables and the champion markers.
- **robots.txt:** `/wiki/` article pages are allowed for all agents. `/api/` and `/w/` are disallowed, so the app does **not** use the REST API (`/api/rest_v1/`) or `action=parse`.
- **License:** text and tables are CC BY-SA 4.0. The rankings page credits Wikipedia and links to the article.
- **Accuracy:** the article is community-maintained and mirrors the official UFC rankings; it can lag an official release by hours. The rankings page shows the release date the article states and the time of the last sync. A snapshot is stored only when the content changes (content hash), so movement is measured between real releases.

### YouTube (official UFC channel)

- **API:** `playlistItems.list` on the channel's uploads playlist (latest 100 uploads), then `videos.list` (`contentDetails,status`) for durations and the `embeddable` flag. The key goes in the `X-Goog-Api-Key` request header, so it never appears in a URL, a log or an error message.
- **robots.txt:** `www.googleapis.com` returns 404 for `/robots.txt` (no restrictions). The keyless channel feed at `youtube.com/feeds/videos.xml` is **disallowed** by youtube.com's robots.txt, so the app does not use it. Without `YOUTUBE_API_KEY` the videos job is skipped and the video center explains that videos are not configured.
- **Playback:** a video with `embeddable: true` plays in the YouTube embedded player after the visitor presses play. Before that the page shows only the thumbnail (from `i.ytimg.com`) and a play button; no iframe is loaded. A video whose owner disabled embedding links out to youtube.com instead.
- **Quota:** one sync uses about 4 units (two pages of uploads, two batches of details), under 100 units per channel per day against the default allowance of 10,000.
- **Terms:** [YouTube API Services Terms of Service](https://developers.google.com/youtube/terms/api-services-terms-of-service).

### News

- **ESPN MMA news:** the JSON news endpoint above. Headline, short summary, image, time and link to the original article.
- **MMA Fighting:** `https://www.mmafighting.com/rss/current.xml`, allowed by its robots.txt for all agents. Items are filtered to UFC-related headlines.
- The app stores only headline, summary, publish time and link, and every item links to the original article. Full articles are never copied.

Each news item is classified from its headline and summary:

| Label | Meaning |
|---|---|
| Official | Published by an official source (none of the current news sources is official) |
| Confirmed | Media reporting an official announcement ("announced", "confirmed", "made official") |
| Report | Media reports, plans, talks or rumors ("reportedly", "according to sources", "in talks", "targeting") |
| Coverage | Everything else (results coverage, interviews, analysis) |

Report wording takes priority: a headline that says both "reportedly" and "official" is labeled Report. The classification is a keyword heuristic, so the label says what kind of wording the article uses, not whether the claim is true.

## Freshness

Every page that shows synced data shows when it was last updated. The label turns amber when the data is older than expected for that kind of data: 15 minutes for a live card, 6 hours for upcoming events, news and videos, 48 hours for rankings, a week for a fighter profile. The live center shows the time of the last update and states plainly that the data trails the broadcast.

## Sources deliberately not used

| Source | Why not |
|---|---|
| ufc.com | Returns 403 to automated requests, and its terms do not permit scraping. |
| ufcstats.com | Serves a bot challenge to automated clients; working around it would ignore the site's wishes. |
| youtube.com RSS feeds | Disallowed by youtube.com/robots.txt. |
| Wikipedia REST API and `action=parse` | Disallowed by en.wikipedia.org/robots.txt (`/api/`, `/w/`). |
| Betting odds | Not needed. The app takes no odds and gives no betting advice. |

To add a licensed or permitted source, see [API.md](API.md#adding-a-provider).
