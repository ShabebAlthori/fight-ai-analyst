/**
 * Google Gemini call for the analyst (server only). Uses the official Google Gen AI SDK with
 * structured JSON output; the API key comes from GEMINI_API_KEY and never reaches the browser.
 */
import 'server-only';
import { ApiError, GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { env } from '../env';
import { AnalystError } from './errors';

let client: GoogleGenAI | null = null;
function getClient() {
  // timeout bounds one request; one retry on transient errors.
  client ??= new GoogleGenAI({ apiKey: env.geminiApiKey, httpOptions: { timeout: 120_000, retryOptions: { attempts: 2 } } });
  return client;
}

/** JSON Schema for Gemini's responseJsonSchema: zod's output minus the `$schema` marker Gemini does not accept. */
export function geminiJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const { $schema: _ignored, ...rest } = z.toJSONSchema(schema) as Record<string, unknown>;
  void _ignored;
  return rest;
}

/** The parts of a generateContent response this module reads (plain objects work in tests). */
export interface GeminiResponseLike {
  candidates?: { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[];
  promptFeedback?: { blockReason?: string };
  modelVersion?: string;
}

const REFUSAL_REASONS = new Set(['SAFETY', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII', 'RECITATION']);

/** Checks why generation stopped and returns the parsed JSON, or throws an AnalystError. */
export function interpretGeminiResponse(res: GeminiResponseLike, model: string): { data: unknown; servedBy: string } {
  if (res.promptFeedback?.blockReason) throw new AnalystError('refused', res.promptFeedback.blockReason);
  const candidate = res.candidates?.[0];
  if (!candidate) throw new AnalystError('invalid_output', 'no candidate');
  const reason = candidate.finishReason;
  if (reason && REFUSAL_REASONS.has(reason)) throw new AnalystError('refused', reason);
  if (reason === 'MAX_TOKENS') throw new AnalystError('truncated');
  if (reason && reason !== 'STOP') throw new AnalystError('invalid_output', reason);
  const text = (candidate.content?.parts ?? [])
    .filter((p) => !p.thought && typeof p.text === 'string')
    .map((p) => p.text)
    .join('');
  try {
    return { data: JSON.parse(text), servedBy: res.modelVersion || model };
  } catch {
    throw new AnalystError('invalid_output', 'response is not JSON');
  }
}

/** Maps SDK and network errors to analyst error codes. */
export function geminiError(e: unknown): AnalystError {
  if (e instanceof AnalystError) return e;
  if (e instanceof ApiError) {
    if (e.status === 401 || e.status === 403 || (e.status === 400 && /api[ _-]?key/i.test(e.message))) {
      return new AnalystError('upstream_auth', `${e.status} ${e.message}`);
    }
    if (e.status === 429 || e.status === 503) return new AnalystError('upstream_busy', `${e.status} ${e.message}`);
    return new AnalystError('upstream_error', `${e.status} ${e.message}`);
  }
  return new AnalystError('upstream_error', e instanceof Error ? e.message : String(e));
}

export async function callGemini(input: { system: string; user: string; model: string; schema: z.ZodType }) {
  try {
    const res = await getClient().models.generateContent({
      model: input.model,
      contents: input.user,
      config: {
        systemInstruction: input.system,
        responseMimeType: 'application/json',
        responseJsonSchema: geminiJsonSchema(input.schema),
        maxOutputTokens: 16000,
      },
    });
    return interpretGeminiResponse(res as GeminiResponseLike, input.model);
  } catch (e) {
    throw geminiError(e);
  }
}
