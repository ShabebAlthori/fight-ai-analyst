/**
 * AI fight analyst: turns the database facts for a matchup into a structured, clearly-labelled
 * interpretation with Google Gemini or Claude (whichever key is configured). Runs only on the
 * server; API keys never reach the browser.
 */
import 'server-only';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { getDb, schema as s } from '../db/client';
import { aiProvider, analystModel } from '../env';
import { callClaude } from './claude';
import { AnalystError } from './errors';
import { factsForModel, factsHash, type MatchupFacts } from './facts';
import { callGemini } from './gemini';

export { AnalystError };

/** Bump when the prompt or schema changes so cached analyses are regenerated. */
export const PROMPT_VERSION = 'analyst-v1';

/** Facts the model may cite. The page prints the value from the database, never the model's text. */
export const FACT_KEYS = [
  'record',
  'koTkoWins',
  'submissionWins',
  'decisionWins',
  'koTkoLosses',
  'submissionLosses',
  'age',
  'height',
  'reach',
  'stance',
  'ranking',
  'streak',
  'lastFights',
  'recentOpponents',
  'sigStrikesLandedPerMin',
  'sigStrikeAccuracy',
  'sigStrikesAbsorbedPerMin',
  'sigStrikeDefense',
  'takedownAvg',
  'takedownAccuracy',
  'takedownDefense',
  'submissionAvg',
  'koPercentage',
  'decisionPercentage',
  'previousMeetings',
] as const;
export type FactKey = (typeof FACT_KEYS)[number];

const Side = z.enum(['a', 'b']);
const PerSide = z.object({ a: z.array(z.string()), b: z.array(z.string()) });

export const AnalysisSchema = z.object({
  styles: z.object({ a: z.string(), b: z.string() }),
  strengths: PerSide,
  weaknesses: PerSide,
  advantages: z.array(z.object({ side: Side, area: z.string(), explanation: z.string() })),
  tactics: PerSide,
  prediction: z.object({
    pick: z.enum(['a', 'b', 'none']),
    /** Estimated win probability for the picked side, in percent. */
    probability: z.number().nullable(),
    method: z.enum(['ko_tko', 'submission', 'decision', 'unclear']),
    confidence: z.enum(['low', 'medium', 'high']),
    reasoning: z.string(),
  }),
  uncertainty: z.array(z.string()),
  statsReferenced: z.array(z.object({ side: z.enum(['a', 'b', 'both']), fact: z.enum(FACT_KEYS), why: z.string() })),
});
export type Analysis = z.infer<typeof AnalysisSchema>;

export interface StoredAnalysis {
  analysis: Analysis;
  model: string;
  servedBy: string;
  generatedAt: string;
  /** Notes about adjustments made by our own guardrails (e.g. confidence capped). */
  adjusted: string[];
}

const SYSTEM = `You are the fight analyst for UFC HUB, a fan site. You write a pre-fight breakdown of one MMA matchup.

Your only knowledge of these fighters is the JSON facts in the user message, taken from the site's database. Treat it as complete for your purposes:
- Use no other statistic, record, result, injury, camp change, weight-cut story, betting line or quote, even if you believe you know it. If something is not in the facts, it is unknown here; say so where it matters.
- Values listed under careerStatsNotAvailable are missing, not zero. Do not estimate them.
- Percentages are 0-100. Rates are per 15 minutes for takedowns and submissions, per minute for strikes.
- When dataCompleteness is "limited", confidence cannot be "high", and the uncertainty list must name what is missing.

Write for an informed fan: concrete, specific to these two fighters, no filler. Each list item is one or two sentences. Give 2-4 items per list where the facts support it; fewer is fine when they do not. Styles describe how each fighter tends to win and lose, inferred from the numbers and methods in the facts.

Prediction: pick a side only when the facts point that way; otherwise use "none". probability is your estimated win probability for the picked side in percent (50-85), or null with "none". The facts are a small sample; stay calibrated.

statsReferenced lists the facts your reasoning relied on, by key. Only cite facts that are present for that side.

This is entertainment analysis, not betting advice. Refer to fighters by name. Fighter "a" is fighterA, "b" is fighterB.`;

function languageLine(locale: string) {
  return locale === 'ar'
    ? 'Write every text field in Modern Standard Arabic. Keep fighter names, event names and technique names that have no common Arabic form in their original Latin spelling.'
    : 'Write every text field in English.';
}

/** Guardrails applied after the model answers: they only make the output more conservative. */
export function applyGuardrails(a: Analysis, facts: MatchupFacts): { analysis: Analysis; adjusted: string[] } {
  const adjusted: string[] = [];
  const out: Analysis = structuredClone(a);
  const p = out.prediction;
  if (p.pick === 'none') p.probability = null;
  if (p.probability != null) {
    const clamped = Math.min(85, Math.max(50, Math.round(p.probability)));
    if (clamped !== p.probability) adjusted.push('probability_clamped');
    p.probability = clamped;
  }
  if (facts.completeness === 'limited' && p.confidence === 'high') {
    p.confidence = 'medium';
    adjusted.push('confidence_capped');
  }
  // Drop citations of facts that do not exist for that side, so the page never shows an empty "reference".
  const before = out.statsReferenced.length;
  out.statsReferenced = out.statsReferenced.filter((r) => {
    const sides = r.side === 'both' ? (['a', 'b'] as const) : [r.side];
    return sides.every((sd) => factPresent(facts, sd, r.fact));
  });
  if (out.statsReferenced.length !== before) adjusted.push('citations_dropped');
  return { analysis: out, adjusted };
}

export function factPresent(facts: MatchupFacts, side: 'a' | 'b', key: FactKey): boolean {
  const f = facts[side];
  switch (key) {
    case 'record':
      return Boolean(f.record || f.cardRecord);
    case 'koTkoWins':
    case 'submissionWins':
    case 'decisionWins':
    case 'koTkoLosses':
    case 'submissionLosses':
      return f.finishes?.[key] != null;
    case 'age':
      return f.age != null;
    case 'height':
      return f.heightIn != null;
    case 'reach':
      return f.reachIn != null;
    case 'stance':
      return Boolean(f.stance);
    case 'ranking':
      return true; // "unranked" is itself a fact from the current rankings
    case 'streak':
      return f.streak != null;
    case 'lastFights':
      return f.lastFights.length > 0;
    case 'recentOpponents':
      return f.recentRankedOpponents != null;
    case 'previousMeetings':
      return true;
    default:
      return f.stats[key] != null;
  }
}

export async function getCachedAnalysis(facts: MatchupFacts, locale: string): Promise<StoredAnalysis | null> {
  const db = await getDb();
  const row = await db.query.aiAnalyses.findFirst({
    where: and(eq(s.aiAnalyses.inputHash, factsHash(facts, PROMPT_VERSION)), eq(s.aiAnalyses.locale, locale), eq(s.aiAnalyses.model, analystModel())),
  });
  if (!row) return null;
  const parsed = z
    .object({ analysis: AnalysisSchema, servedBy: z.string(), adjusted: z.array(z.string()).default([]) })
    .safeParse(row.output);
  if (!parsed.success) return null;
  return { analysis: parsed.data.analysis, servedBy: parsed.data.servedBy, adjusted: parsed.data.adjusted, model: row.model, generatedAt: row.createdAt.toISOString() };
}

const inflight = new Map<string, Promise<StoredAnalysis>>();

/** Generate (or regenerate) an analysis. Concurrent requests for the same input share one API call. */
export function generateAnalysis(facts: MatchupFacts, locale: 'en' | 'ar'): Promise<StoredAnalysis> {
  if (!aiProvider()) return Promise.reject(new AnalystError('not_configured'));
  const hash = factsHash(facts, PROMPT_VERSION);
  const key = `${hash}:${locale}:${analystModel()}`;
  const existing = inflight.get(key);
  if (existing) return existing;
  const p = run(facts, locale, hash).finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

async function run(facts: MatchupFacts, locale: 'en' | 'ar', hash: string): Promise<StoredAnalysis> {
  const provider = aiProvider();
  if (!provider) throw new AnalystError('not_configured');
  const model = analystModel();
  const input = {
    system: SYSTEM,
    user: `${languageLine(locale)}\n\n<facts>\n${JSON.stringify(factsForModel(facts), null, 1)}\n</facts>`,
    model,
    schema: AnalysisSchema,
  };
  const { data, servedBy } = provider === 'gemini' ? await callGemini(input) : await callClaude(input);
  const parsed = AnalysisSchema.safeParse(data);
  if (!parsed.success) throw new AnalystError('invalid_output');

  const { analysis, adjusted } = applyGuardrails(parsed.data, facts);
  const db = await getDb();
  const output = { analysis, servedBy, adjusted };
  const [row] = await db
    .insert(s.aiAnalyses)
    .values({
      fightId: facts.fight?.id ?? null,
      fighterAId: facts.a.id,
      fighterBId: facts.b.id,
      locale,
      model,
      inputHash: hash,
      output,
    })
    .onConflictDoUpdate({
      target: [s.aiAnalyses.inputHash, s.aiAnalyses.locale, s.aiAnalyses.model],
      set: { output, createdAt: new Date() },
    })
    .returning({ createdAt: s.aiAnalyses.createdAt });
  return { analysis, model, servedBy, generatedAt: row.createdAt.toISOString(), adjusted };
}
