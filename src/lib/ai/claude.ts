/**
 * Claude call for the analyst (server only), used when ANTHROPIC_API_KEY is set and Gemini is not
 * selected. Structured output via the Anthropic SDK's zod helper.
 */
import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import type { z } from 'zod';
import { env } from '../env';
import { AnalystError } from './errors';

// Models that accept server-side refusal fallbacks. Other models (if ANTHROPIC_MODEL is changed)
// are called without them, since the parameter is not accepted there.
const FALLBACK_MODELS = new Set(['claude-fable-5-2', 'claude-fable-5-1', 'claude-opus-5-5', 'claude-opus-5', 'claude-sonnet-5-5']);
export function fallbackParams(model: string) {
  return FALLBACK_MODELS.has(model) ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {};
}

let client: Anthropic | null = null;
function getClient() {
  // Reads ANTHROPIC_API_KEY from the server environment. maxRetries/timeout bound the wait for one request.
  client ??= new Anthropic({ apiKey: env.anthropicApiKey, maxRetries: 1, timeout: 120_000 });
  return client;
}

export async function callClaude(input: { system: string; user: string; model: string; schema: z.ZodType }) {
  let response;
  try {
    response = await getClient().beta.messages.parse({
      model: input.model,
      max_tokens: 16000,
      // On a policy decline the API retries on its default fallback model within the same call.
      ...fallbackParams(input.model),
      output_config: { effort: env.anthropicEffort, format: betaZodOutputFormat(input.schema) },
      system: input.system,
      messages: [{ role: 'user', content: input.user }],
    });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw new AnalystError('upstream_auth', e.message);
    if (e instanceof Anthropic.RateLimitError) throw new AnalystError('upstream_busy', e.message);
    if (e instanceof Anthropic.APIError) throw new AnalystError('upstream_error', `${e.status ?? ''} ${e.message}`);
    throw new AnalystError('upstream_error', e instanceof Error ? e.message : String(e));
  }
  if (response.stop_reason === 'refusal') throw new AnalystError('refused', response.stop_details?.category ?? undefined);
  if (response.stop_reason === 'max_tokens') throw new AnalystError('truncated');
  return { data: response.parsed_output, servedBy: response.model };
}
