# AI fight analyst

The analyst writes a pre-fight breakdown of an upcoming bout or any two fighters: styles, strengths, weaknesses, advantages, tactics, a prediction with confidence, and what is uncertain. It is optional; without configuration the analyst pages still show the factual comparison and a notice that AI analysis is not configured.

Pages: `/en/analyst` (pick a bout or two fighters), `/en/analyst/<fightId>`, `/en/analyst?a=<slug>&b=<slug>`, and the same under `/ar/`.

## Configuration

The analyst calls the Claude API from the server. The key is read from the server environment and never reaches the browser: `src/lib/env.ts` imports `server-only`, so importing it from a client component fails the build.

1. Create an API key in the [Claude Console](https://console.anthropic.com/) under **Settings → API keys**. A workspace with a spend limit is a good idea for a public site.
2. Put it in `.env.local` (local) or your host's secret settings (production):

   ```bash
   ANTHROPIC_API_KEY=sk-ant-...
   # optional
   ANTHROPIC_MODEL=claude-opus-5-5   # default
   ANTHROPIC_EFFORT=medium           # low | medium | high | xhigh | max
   ```

3. Restart the server. The analyst pages show a **Generate analysis** button.

The app reads only `ANTHROPIC_API_KEY`. It does not use credentials from `ant auth login` or other profiles, so a deployed server and a local machine are configured the same way. Never commit the key, and never put it in a `NEXT_PUBLIC_` variable.

| Variable | Default | Notes |
|---|---|---|
| `ANTHROPIC_API_KEY` | empty (analyst off) | Required to generate analyses |
| `ANTHROPIC_MODEL` | `claude-opus-5-5` | Analyses are cached per model, so changing it means new analyses are generated on request |
| `ANTHROPIC_EFFORT` | `medium` | How much the model reasons before answering. `medium` suits this task; `high` is slower and costs more. An invalid value falls back to `medium`. |

## How it keeps facts and interpretation apart

1. **Facts come from the database.** `src/lib/ai/facts.ts` builds the matchup facts from synced data only: record, wins and losses by method, age, height, reach, stance, ranking, career statistics, streak, last five fights, recent ranked opponents and previous meetings. Statistics the source does not publish are listed as *not available*, not as zero.
2. **The page shows those facts first**, in a "Facts from the data" panel with its sources and the rankings date. That panel is rendered from the database, not from the model.
3. **The model gets the same facts as JSON**, without image URLs, internal ids or sync timestamps, and a system prompt telling it to use nothing else: no outside statistics, injuries, betting lines or quotes. Missing is not zero, and limited data rules out "high" confidence.
4. **The answer is structured.** The request uses structured outputs (`output_config.format`, generated from the zod `AnalysisSchema`), so the response is JSON with fixed fields. Each statistic the model cites names a fact key from a fixed list, and the page prints that fact's value from the database next to the model's explanation. The model never supplies the numbers that are displayed.
5. **Guardrails run after the model answers** (`applyGuardrails`). They can only make the output more cautious:
   - the win probability is clamped to 50–85%, and removed when no side is picked;
   - "high" confidence is lowered to "medium" when the data is limited (a fighter has no record, or no career statistics);
   - a citation of a fact that is missing for that fighter is dropped.

   Every adjustment is listed under the analysis.
6. **The page labels the analysis as AI-generated**, shows the model, the generation time and the uncertainty list, and says it is not betting advice.

## Request details

`src/lib/ai/analyst.ts`, using `@anthropic-ai/sdk`:

- `client.beta.messages.parse` with `model` from `ANTHROPIC_MODEL`, `max_tokens: 16000`, `output_config: { effort, format }`. The `thinking` parameter is omitted: Claude Opus 5.5 uses adaptive thinking by default.
- **Server-side fallback is enabled** (`betas: ["server-side-fallback-2026-07-01"]`, `fallbacks: "default"`). If the model's safety classifiers decline a request, the API retries it on a fallback model within the same call. The footer shows "served by …" when the answering model differs from the configured one. These parameters are sent only for models that support them (Claude Opus 5.5 and 5, Claude Sonnet 5.5, Claude Fable 5.2 and 5.1); with any other `ANTHROPIC_MODEL` the request is sent without them.
- `stop_reason` is checked before the output is used: `refusal` → `refused`, `max_tokens` → `truncated`. Output that does not match the schema → `invalid_output`. Nothing is stored in those cases.
- Timeout 120 s, one SDK retry. A generation can take a minute or more at higher effort settings, so the page shows a progress state and the API route allows 120 s (`maxDuration`).

## Caching and regeneration

Analyses are stored in the `ai_analyses` table, keyed by a SHA-256 hash of the facts sent to the model plus the prompt version (`PROMPT_VERSION`), together with the language and model.

- The first visitor to press **Generate** pays for the call. Everyone else gets the stored analysis instantly, marked as saved, with its generation time.
- When the facts change (a new result, a ranking update, a profile sync), the hash changes and the stored analysis no longer matches. The page then offers to generate a new one.
- **Regenerate** replaces the stored analysis for the same facts.
- Two simultaneous requests for the same facts, language and model share one API call.

## Cost controls

- Generation is only ever triggered by a visitor pressing the button; nothing is generated in the background.
- Per client: 4 generations per 10 minutes. Per server instance: 60 generations per hour. Cheap requests (cache lookups) are limited to 30 per minute per client. These limits are in memory per instance; see [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md).
- `max_tokens` caps each call. At Claude Opus 5.5 prices ($4 per million input tokens, $20 per million output tokens) the output cap bounds a single call at about $0.32; typical calls use far fewer output tokens. Check real usage in the Console's usage page, and set a workspace spend limit.
- Lower `ANTHROPIC_EFFORT` to `low` to reduce cost and latency. Raise it only if you see better analyses at a higher level.

## What is sent to Anthropic

Only public sports data about the two fighters and the bout (names, records, physicals, rankings, statistics, recent results, event name and date) and the language. No visitor data, cookies, IP addresses or account information is sent.

## HTTP API

`POST /api/analyst`, same-origin only.

```jsonc
// an upcoming bout
{ "fightId": 608, "locale": "en" }
// any two fighters (slugs from /fighters/<slug>)
{ "a": "<fighter-slug>", "b": "<fighter-slug>", "locale": "ar", "regenerate": false }
```

Success (200):

```jsonc
{
  "analysis": { "styles": {…}, "strengths": {…}, "weaknesses": {…}, "tactics": {…},
                "advantages": [...], "prediction": { "pick": "a", "probability": 58, "method": "decision", "confidence": "medium", "reasoning": "…" },
                "uncertainty": [...], "statsReferenced": [ { "side": "a", "fact": "sigStrikeAccuracy", "why": "…" } ] },
  "model": "claude-opus-5-5",
  "servedBy": "claude-opus-5-5",
  "generatedAt": "2026-12-14T21:40:00.000Z",
  "adjusted": [],
  "cached": false
}
```

| Status | `error` | Meaning |
|---|---|---|
| 400 | `invalid_body` | Body does not match either shape |
| 403 | `forbidden` | Cross-origin request |
| 404 | `not_found` | Unknown fight or fighter |
| 422 | `insufficient_data` | Neither fighter has a record in the database yet |
| 422 | `refused` | The model declined, including after fallback |
| 429 | `rate_limited` | Includes `retryAfter` in seconds |
| 502 | `truncated`, `invalid_output`, `upstream_error` | The API call failed or returned unusable output |
| 503 | `not_configured` | No `ANTHROPIC_API_KEY` |
| 503 | `upstream_busy` | The Claude API is rate-limiting or overloaded; try again shortly |
| 503 | `upstream_auth` | The key is invalid, revoked or lacks access to the model |

The server logs the error code and the API's message (which includes the request id) for each failure.

## Troubleshooting

- **"AI analysis is not configured"**: `ANTHROPIC_API_KEY` is empty in the server's environment. Set it and restart.
- **`upstream_auth`**: check the key in the Console, and that its workspace can use `ANTHROPIC_MODEL`.
- **`upstream_busy`**: your organization's rate limit was reached. Wait, or raise limits in the Console.
- **Analyses look thin**: the fighters may not have synced profiles yet ("limited data" warning). Profiles sync in the background; opening the page queues missing ones.

## Changing the prompt or schema

Edit `SYSTEM` or `AnalysisSchema` in `src/lib/ai/analyst.ts` and bump `PROMPT_VERSION`. The bump changes the cache key, so old analyses are not served for the new prompt. Keep `FACT_KEYS` in step with the facts builder, and run `npm test` (the analyst tests cover the guardrails, the schema and the hash).
