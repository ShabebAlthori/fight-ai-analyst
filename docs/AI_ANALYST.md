# AI fight analyst

The analyst writes a pre-fight breakdown of an upcoming bout or any two fighters: styles, strengths, weaknesses, advantages, tactics, a prediction with confidence, and what is uncertain. It is optional; without configuration the analyst pages still show the factual comparison and a notice that AI analysis is not configured.

Pages: `/en/analyst` (pick a bout or two fighters), `/en/analyst/<fightId>`, `/en/analyst?a=<slug>&b=<slug>`, and the same under `/ar/`.

## Configuration

The analyst runs on **Google Gemini** by default and can use **Claude** instead. Either way the call happens on the server: keys are read from the server environment and never reach the browser (`src/lib/env.ts` imports `server-only`, so importing it from a client component fails the build). Never commit a key, and never put one in a `NEXT_PUBLIC_` variable.

### Gemini (default)

1. Create an API key in [Google AI Studio](https://aistudio.google.com/apikey) (**Get API key**). For a public site, use a key from a Google Cloud project with billing and a budget alert, and restrict the key to the Generative Language API.
2. Put it in `.env.local` (local) or your host's secret settings (production):

   ```bash
   GEMINI_API_KEY=...
   # optional
   GEMINI_MODEL=gemini-3.5-flash   # default
   ```

3. Restart the server. The analyst pages show a **Generate analysis** button.

`gemini-3.5-flash` is the default because it is a dated, non-preview release (results stay consistent and cached analyses stay valid) and fast: an analysis takes about 15 seconds. Any model your key lists that supports `generateContent` and JSON output can be set in `GEMINI_MODEL`, for example a Pro model for deeper reasoning at higher cost and latency. Moving aliases such as `gemini-flash-latest` work, but they change model without notice.

### Claude (alternative)

```bash
ANTHROPIC_API_KEY=sk-ant-...          # from https://console.anthropic.com/ → Settings → API keys
ANTHROPIC_MODEL=claude-opus-5-5       # default
ANTHROPIC_EFFORT=medium               # low | medium | high | xhigh | max
```

### Which provider is used

| Variable | Default | Notes |
|---|---|---|
| `ANALYST_PROVIDER` | empty | `gemini` or `anthropic`. Only needed when both keys are set. Empty: Gemini if `GEMINI_API_KEY` is set, otherwise Claude if `ANTHROPIC_API_KEY` is set, otherwise the analyst is off. |
| `GEMINI_API_KEY` | empty | Google Gemini API key |
| `GEMINI_MODEL` | `gemini-3.5-flash` | Gemini model id |
| `ANTHROPIC_API_KEY` | empty | Claude API key |
| `ANTHROPIC_MODEL` | `claude-opus-5-5` | Claude model id |
| `ANTHROPIC_EFFORT` | `medium` | Claude reasoning effort; an invalid value falls back to `medium` |

Analyses are cached per model, so switching provider or model means new analyses are generated on request; old ones stay in the database.

## How it keeps facts and interpretation apart

1. **Facts come from the database.** `src/lib/ai/facts.ts` builds the matchup facts from synced data only: record, wins and losses by method, age, height, reach, stance, ranking, career statistics, streak, last five fights, recent ranked opponents and previous meetings. Statistics the source does not publish are listed as *not available*, not as zero.
2. **The page shows those facts first**, in a "Facts from the data" panel with its sources and the rankings date. That panel is rendered from the database, not from the model.
3. **The model gets the same facts as JSON**, without image URLs, internal ids or sync timestamps, and a system prompt telling it to use nothing else: no outside statistics, injuries, betting lines or quotes. Missing is not zero, and limited data rules out "high" confidence.
4. **The answer is structured.** The request asks for JSON matching a schema generated from the zod `AnalysisSchema` (Gemini: `responseMimeType: "application/json"` with `responseJsonSchema`; Claude: structured outputs). The response is then validated against the same zod schema; anything that does not match is rejected, not repaired. Each statistic the model cites names a fact key from a fixed list, and the page prints that fact's value from the database next to the model's explanation. The model never supplies the numbers that are displayed.
5. **Guardrails run after the model answers** (`applyGuardrails`). They can only make the output more cautious:
   - the win probability is clamped to 50–85%, and removed when no side is picked;
   - "high" confidence is lowered to "medium" when the data is limited (a fighter has no record, or no career statistics);
   - a citation of a fact that is missing for that fighter is dropped.

   Every adjustment is listed under the analysis.
6. **The page labels the analysis as AI-generated**, shows the model, the generation time and the uncertainty list, and says it is not betting advice.

## Request details

The shared logic (facts, prompt, schema, guardrails, cache) is in `src/lib/ai/analyst.ts`. Each provider has a small module:

**Gemini**: `src/lib/ai/gemini.ts`, official Google Gen AI SDK (`@google/genai`):

- `models.generateContent` with `systemInstruction`, `responseMimeType: "application/json"`, `responseJsonSchema` and `maxOutputTokens: 16000`. The model's default thinking setting is used.
- Before the output is used: a blocked prompt (`promptFeedback.blockReason`) or a safety-related finish reason (`SAFETY`, `BLOCKLIST`, `PROHIBITED_CONTENT`, `SPII`, `RECITATION`) → `refused`; `MAX_TOKENS` → `truncated`; text that is not valid JSON → `invalid_output`. Thought parts are ignored. Nothing is stored in those cases.
- The footer shows "Answered by …" when the response's `modelVersion` differs from `GEMINI_MODEL` (Google can serve a request with a newer version of the model).
- Errors: HTTP 401/403, or 400 "API key not valid" → `upstream_auth`; 429 or 503 → `upstream_busy`; anything else → `upstream_error`.
- Timeout 120 s, one retry.

**Claude**: `src/lib/ai/claude.ts`, `@anthropic-ai/sdk`:

- `client.beta.messages.parse` with `max_tokens: 16000` and `output_config: { effort, format }`.
- Server-side refusal fallback (`fallbacks: "default"`) is sent for the models that support it, so a declined request is retried on a fallback model within the same call.
- `stop_reason` `refusal` → `refused`, `max_tokens` → `truncated`. Timeout 120 s, one retry.

The API route allows 120 s (`maxDuration`).

## Caching and regeneration

Analyses are stored in the `ai_analyses` table, keyed by a SHA-256 hash of the facts sent to the model plus the prompt version (`PROMPT_VERSION`), together with the language and model.

- The first visitor to press **Generate** pays for the call. Everyone else gets the stored analysis instantly, marked as saved, with its generation time.
- When the facts change (a new result, a ranking update, a profile sync), the hash changes and the stored analysis no longer matches. The page then offers to generate a new one.
- **Regenerate** replaces the stored analysis for the same facts.
- Two simultaneous requests for the same facts, language and model share one API call.

## Cost controls

- Generation is only ever triggered by a visitor pressing the button; nothing is generated in the background.
- Per client: 4 generations per 10 minutes. Per server instance: 60 generations per hour. Cheap requests (cache lookups) are limited to 30 per minute per client. These limits are in memory per instance; see [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md).
- Each call is capped at 16,000 output tokens. One analysis sends a few thousand input tokens of facts.
- Gemini: see [Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing) for your model and tier, and set a budget alert on the Google Cloud project. The free tier has low per-minute and per-day request limits; when they are reached, generation fails with `upstream_busy` until the limit resets.
- Claude: check usage in the Console, set a workspace spend limit, and lower `ANTHROPIC_EFFORT` to `low` to reduce cost and latency.

## What is sent to the AI provider

Only public sports data about the two fighters and the bout (names, records, physicals, rankings, statistics, recent results, event name and date) and the language. No visitor data, cookies, IP addresses or account information is sent.

On the Gemini API's free tier, Google's terms allow it to use prompts and responses to improve its products, and they may be reviewed by people. A project with billing enabled is treated as a paid service and is not used that way. See the [Gemini API Additional Terms](https://ai.google.dev/gemini-api/terms). Because only public sports data is sent, the free tier is acceptable for this app, but a paid project is recommended for a public site anyway (higher limits).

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
                "advantages": [...], "prediction": { "pick": "a", "probability": 58, "method": "decision", "confidence": "low", "reasoning": "…" },
                "uncertainty": [...], "statsReferenced": [ { "side": "both", "fact": "reach", "why": "…" } ] },
  "model": "gemini-3.5-flash",
  "servedBy": "gemini-3.6-flash",
  "generatedAt": "2026-12-15T02:33:00.000Z",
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
| 422 | `refused` | The model or the provider's safety filters declined |
| 429 | `rate_limited` | This app's own limit; includes `retryAfter` in seconds |
| 502 | `truncated`, `invalid_output`, `upstream_error` | The API call failed or returned unusable output |
| 503 | `not_configured` | No `GEMINI_API_KEY` or `ANTHROPIC_API_KEY` |
| 503 | `upstream_busy` | The provider is rate-limiting (including free-tier quota) or overloaded; try again later |
| 503 | `upstream_auth` | The key is invalid, revoked or lacks access to the model |

The server logs the error code and the provider's message for each failure, prefixed `[analyst]`. Keys are never logged.

## Troubleshooting

- **"AI analysis is not configured"**: neither key is set in the server's environment. Set `GEMINI_API_KEY` and restart.
- **`upstream_auth`**: the key is wrong or was deleted. Check it in AI Studio (or the Claude Console), and that it can use the configured model.
- **`upstream_busy`**: the provider's rate limit or daily quota was reached. Wait, or move the key to a billed project.
- **`invalid_output`** after changing `GEMINI_MODEL`: some models (image, audio, TTS) cannot return JSON. Use a text model.
- **Analyses look thin**: the fighters may not have synced profiles yet ("limited data" warning). Profiles sync in the background; opening the page queues missing ones.

## Changing the prompt or schema

Edit `SYSTEM` or `AnalysisSchema` in `src/lib/ai/analyst.ts` and bump `PROMPT_VERSION`. The bump changes the cache key, so old analyses are not served for the new prompt. Keep `FACT_KEYS` in step with the facts builder, and run `npm test` (the analyst tests cover the guardrails, the schema, the hash and how Gemini responses and errors are interpreted).
