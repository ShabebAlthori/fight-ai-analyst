import { describe, expect, it } from 'vitest';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { AnalysisSchema, FACT_KEYS, applyGuardrails, factPresent, type Analysis } from '@/lib/ai/analyst';
import { fallbackParams } from '@/lib/ai/claude';
import { geminiError, geminiJsonSchema, interpretGeminiResponse } from '@/lib/ai/gemini';
import { ApiError } from '@google/genai';
import { factsForModel, factsHash, type FighterFacts, type MatchupFacts } from '@/lib/ai/facts';

function fighter(over: Partial<FighterFacts> = {}): FighterFacts {
  return {
    id: 1,
    slug: 'a',
    name: 'Fighter A',
    nickname: null,
    headshotUrl: 'https://example.com/a.png',
    flagUrl: null,
    country: 'USA',
    countryCode: 'US',
    division: 'lightweight',
    record: { wins: 20, losses: 4, draws: 0, noContests: null },
    cardRecord: null,
    finishes: { koTkoWins: 8, submissionWins: 5, decisionWins: 7, koTkoLosses: 1, submissionLosses: null },
    age: 31,
    heightIn: 70,
    heightCm: 178,
    reachIn: 72,
    reachCm: 183,
    stance: 'Orthodox',
    ranking: [{ division: 'lightweight', rank: 4, champion: false, interim: false }],
    stats: { sigStrikesLandedPerMin: 5.1, sigStrikeAccuracy: 48, takedownAvg: 1.2 },
    missingStats: ['sigStrikeDefense'],
    streak: { kind: 'W', count: 3 },
    lastFights: [{ date: '2026-06-01', opponent: 'X', result: 'W', method: 'KO/TKO', round: 2, event: 'UFC 1' }],
    recentRankedOpponents: { ranked: 2, total: 5 },
    proBoutsOnFile: 24,
    profileSyncedAt: '2026-12-01T00:00:00.000Z',
    ...over,
  };
}

function facts(over: Partial<MatchupFacts> = {}): MatchupFacts {
  return {
    fight: null,
    a: fighter(),
    b: fighter({ id: 2, slug: 'b', name: 'Fighter B', stats: { sigStrikesLandedPerMin: 3.9 }, reachIn: null, reachCm: null }),
    previousMeetings: [],
    rankingsDate: '2026-12-08',
    completeness: 'good',
    ...over,
  };
}

function analysis(over: Partial<Analysis['prediction']> = {}, refs: Analysis['statsReferenced'] = []): Analysis {
  return {
    styles: { a: 'Pressure striker.', b: 'Counter striker.' },
    strengths: { a: ['Volume'], b: ['Timing'] },
    weaknesses: { a: [], b: [] },
    advantages: [{ side: 'a', area: 'Output', explanation: 'Higher strike rate.' }],
    tactics: { a: ['Pressure'], b: ['Counter'] },
    prediction: { pick: 'a', probability: 62, method: 'decision', confidence: 'medium', reasoning: 'Output.', ...over },
    uncertainty: ['Small sample.'],
    statsReferenced: refs,
  };
}

describe('analyst guardrails', () => {
  it('clamps probability into 50–85 and records the adjustment', () => {
    const r = applyGuardrails(analysis({ probability: 97 }), facts());
    expect(r.analysis.prediction.probability).toBe(85);
    expect(r.adjusted).toContain('probability_clamped');
    expect(applyGuardrails(analysis({ probability: 30 }), facts()).analysis.prediction.probability).toBe(50);
  });

  it('clears probability when no side is picked', () => {
    const r = applyGuardrails(analysis({ pick: 'none', probability: 55 }), facts());
    expect(r.analysis.prediction.probability).toBeNull();
  });

  it('caps confidence when the data is limited', () => {
    const r = applyGuardrails(analysis({ confidence: 'high' }), facts({ completeness: 'limited' }));
    expect(r.analysis.prediction.confidence).toBe('medium');
    expect(r.adjusted).toContain('confidence_capped');
    expect(applyGuardrails(analysis({ confidence: 'high' }), facts()).analysis.prediction.confidence).toBe('high');
  });

  it('drops citations of facts that do not exist for that side', () => {
    const r = applyGuardrails(
      analysis({}, [
        { side: 'a', fact: 'sigStrikeAccuracy', why: 'ok' },
        { side: 'b', fact: 'sigStrikeAccuracy', why: 'missing for B' },
        { side: 'both', fact: 'reach', why: 'B reach unknown' },
        { side: 'both', fact: 'sigStrikesLandedPerMin', why: 'both present' },
      ]),
      facts(),
    );
    expect(r.analysis.statsReferenced.map((x) => `${x.side}:${x.fact}`)).toEqual(['a:sigStrikeAccuracy', 'both:sigStrikesLandedPerMin']);
    expect(r.adjusted).toContain('citations_dropped');
  });

  it('does not mutate the model output', () => {
    const input = analysis({ probability: 99 });
    applyGuardrails(input, facts());
    expect(input.prediction.probability).toBe(99);
  });
});

describe('fact presence', () => {
  it('treats missing stats as absent, not zero', () => {
    const f = facts();
    expect(factPresent(f, 'a', 'sigStrikeDefense')).toBe(false);
    expect(factPresent(f, 'a', 'takedownAvg')).toBe(true);
    expect(factPresent(f, 'b', 'reach')).toBe(false);
    expect(factPresent(f, 'a', 'submissionLosses')).toBe(false);
  });

  it('accepts the card record when no synced record exists', () => {
    const f = facts({ b: fighter({ record: null, finishes: null, cardRecord: '10-2-0' }) });
    expect(factPresent(f, 'b', 'record')).toBe(true);
    expect(factPresent(f, 'b', 'koTkoWins')).toBe(false);
  });
});

describe('facts given to the model', () => {
  it('omits image URLs, ids and sync timestamps', () => {
    const json = JSON.stringify(factsForModel(facts()));
    expect(json).not.toContain('example.com');
    expect(json).not.toContain('profileSyncedAt');
    expect(json).toContain('"careerStatsNotAvailable":["sigStrikeDefense"]');
  });

  it('hash changes with the facts and the prompt version, not with images', () => {
    const base = factsHash(facts(), 'v1');
    expect(factsHash(facts(), 'v1')).toBe(base);
    expect(factsHash(facts(), 'v2')).not.toBe(base);
    expect(factsHash(facts({ a: fighter({ headshotUrl: 'https://example.com/other.png' }) }), 'v1')).toBe(base);
    expect(factsHash(facts({ a: fighter({ age: 32 }) }), 'v1')).not.toBe(base);
  });
});

describe('output schema', () => {
  it('converts to a JSON schema for structured outputs', () => {
    const fmt = betaZodOutputFormat(AnalysisSchema);
    expect(fmt.type).toBe('json_schema');
    expect(JSON.stringify(fmt.schema)).toContain('statsReferenced');
  });

  it('only allows citing known fact keys', () => {
    const bad = analysis({}, [{ side: 'a', fact: 'injuries' as never, why: 'x' }]);
    expect(AnalysisSchema.safeParse(bad).success).toBe(false);
    expect(FACT_KEYS).toContain('previousMeetings');
  });
});

describe('Claude request parameters', () => {
  it('enables server-side fallbacks only for models that accept them', () => {
    expect(fallbackParams('claude-opus-5-5')).toEqual({ betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
    expect(fallbackParams('claude-haiku-5-5')).toEqual({});
    expect(fallbackParams('claude-opus-4-8')).toEqual({});
  });
});

describe('Gemini responses', () => {
  const ok = (text: string, finishReason = 'STOP') => ({ candidates: [{ finishReason, content: { parts: [{ text }] } }], modelVersion: 'gemini-x' });

  it('builds a JSON schema Gemini accepts (no $schema marker, nullable probability)', () => {
    const js = geminiJsonSchema(AnalysisSchema) as any;
    expect(js.$schema).toBeUndefined();
    expect(js.type).toBe('object');
    expect(JSON.stringify(js.properties.prediction.properties.probability)).toContain('null');
  });

  it('parses JSON text and reports the serving model', () => {
    expect(interpretGeminiResponse(ok('{"x":1}'), 'm')).toEqual({ data: { x: 1 }, servedBy: 'gemini-x' });
  });

  it('ignores thought parts', () => {
    const res = { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'thinking…', thought: true }, { text: '{"y":2}' }] } }] };
    expect(interpretGeminiResponse(res, 'm')).toEqual({ data: { y: 2 }, servedBy: 'm' });
  });

  it('maps stop reasons to analyst errors', () => {
    const code = (fn: () => unknown) => {
      try {
        fn();
      } catch (e: any) {
        return e.code;
      }
    };
    expect(code(() => interpretGeminiResponse({ promptFeedback: { blockReason: 'SAFETY' } }, 'm'))).toBe('refused');
    expect(code(() => interpretGeminiResponse(ok('{}', 'SAFETY'), 'm'))).toBe('refused');
    expect(code(() => interpretGeminiResponse(ok('{"a":', 'MAX_TOKENS'), 'm'))).toBe('truncated');
    expect(code(() => interpretGeminiResponse(ok('not json'), 'm'))).toBe('invalid_output');
    expect(code(() => interpretGeminiResponse({ candidates: [] }, 'm'))).toBe('invalid_output');
  });

  it('maps API errors to analyst errors', () => {
    expect(geminiError(new ApiError({ status: 400, message: 'API key not valid. Please pass a valid API key.' })).code).toBe('upstream_auth');
    expect(geminiError(new ApiError({ status: 403, message: 'forbidden' })).code).toBe('upstream_auth');
    expect(geminiError(new ApiError({ status: 429, message: 'quota' })).code).toBe('upstream_busy');
    expect(geminiError(new ApiError({ status: 500, message: 'internal' })).code).toBe('upstream_error');
    expect(geminiError(new Error('network')).code).toBe('upstream_error');
  });
});
