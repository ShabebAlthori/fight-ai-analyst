import { z } from 'zod';
import { error, json, limit, parseBody, sameOrigin } from '@/lib/api';
import { rateLimit } from '@/lib/ratelimit';
import { features } from '@/lib/env';
import { getFighterBySlug } from '@/lib/data/fighters';
import { buildMatchupFacts } from '@/lib/ai/facts';
import { AnalystError, generateAnalysis, getCachedAnalysis } from '@/lib/ai/analyst';

// One analysis can take a while at higher effort settings.
export const maxDuration = 120;

const Body = z.union([
  z.object({ fightId: z.number().int().positive(), locale: z.enum(['en', 'ar']), regenerate: z.boolean().optional() }).strict(),
  z.object({ a: z.string().min(1).max(120), b: z.string().min(1).max(120), locale: z.enum(['en', 'ar']), regenerate: z.boolean().optional() }).strict(),
]);

const STATUS: Record<AnalystError['code'], number> = {
  not_configured: 503,
  refused: 422,
  truncated: 502,
  invalid_output: 502,
  upstream_busy: 503,
  upstream_auth: 503,
  upstream_error: 502,
};

export async function POST(req: Request) {
  if (!sameOrigin(req)) return error(403, 'forbidden');
  if (!features.ai()) return error(503, 'not_configured');
  const cheap = limit(req, 'analyst-read', 30);
  if (cheap) return cheap;
  const body = await parseBody(req, Body);
  if (!body) return error(400, 'invalid_body');

  let facts;
  if ('fightId' in body) {
    facts = await buildMatchupFacts({ fightId: body.fightId });
  } else {
    const [a, b] = await Promise.all([getFighterBySlug(body.a), getFighterBySlug(body.b)]);
    facts = a && b ? await buildMatchupFacts({ aId: a.id, bId: b.id }) : null;
  }
  if (!facts) return error(404, 'not_found');
  if (!facts.a.record && !facts.a.cardRecord && !facts.b.record && !facts.b.cardRecord) return error(422, 'insufficient_data');

  if (!body.regenerate) {
    const cached = await getCachedAnalysis(facts, body.locale);
    if (cached) return json({ ...cached, cached: true });
  }

  // Paid calls: per-client and per-instance ceilings keep costs bounded.
  const perClient = limit(req, 'analyst-gen', 4, 10 * 60_000);
  if (perClient) return perClient;
  const global = rateLimit('analyst-gen:global', 60, 60 * 60_000);
  if (!global.ok) return error(429, 'rate_limited', { retryAfter: global.retryAfter });

  try {
    const result = await generateAnalysis(facts, body.locale);
    return json({ ...result, cached: false });
  } catch (e) {
    if (e instanceof AnalystError) {
      console.error(`[analyst] ${e.code}: ${e.message}`);
      return error(STATUS[e.code], e.code);
    }
    console.error('[analyst] unexpected', e);
    return error(500, 'upstream_error');
  }
}
