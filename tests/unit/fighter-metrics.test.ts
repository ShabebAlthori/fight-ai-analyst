import { describe, expect, it } from 'vitest';
import { currentStreak, edge, lastN, opponentQuality, rowScale, METRICS } from '@/lib/fighter-metrics';

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const history = [
  { date: d('2026-06-15'), result: 'W', opponentExternalId: '1' },
  { date: d('2026-01-25'), result: 'W', opponentExternalId: '2' },
  { date: d('2027-02-01'), result: null, opponentExternalId: '9' }, // upcoming, ignored
  { date: d('2025-03-09'), result: 'W', opponentExternalId: '3' },
  { date: d('2024-04-14'), result: 'L', opponentExternalId: '4' },
  { date: d('2023-07-30'), result: 'W', opponentExternalId: null },
  { date: d('2023-03-18'), result: 'NC', opponentExternalId: '5' },
];

describe('fighter metrics', () => {
  it('computes the current streak from the most recent completed bout', () => {
    expect(currentStreak(history)).toEqual({ kind: 'W', count: 3 });
    expect(currentStreak([{ date: d('2026-01-01'), result: 'D' }])).toBeNull();
    expect(currentStreak([])).toBeNull();
  });

  it('returns the last N completed bouts newest first', () => {
    expect(lastN(history, 5).map((h) => h.result)).toEqual(['W', 'W', 'W', 'L', 'W']);
  });

  it('decides edges, honouring lower-is-better and neutral metrics, and never guesses on missing data', () => {
    const slpm = METRICS.find((m) => m.key === 'sigStrikesLandedPerMin')!;
    const sapm = METRICS.find((m) => m.key === 'sigStrikesAbsorbedPerMin')!;
    const dec = METRICS.find((m) => m.key === 'decisionPercentage')!;
    expect(edge(slpm, 6.3, 4.1)).toBe('a');
    expect(edge(sapm, 6.3, 4.1)).toBe('b');
    expect(edge(dec, 60, 10)).toBeNull();
    expect(edge(slpm, null, 4.1)).toBeNull();
    expect(edge(slpm, 4.1, 4.1)).toBeNull();
  });

  it('scales percentage rows to 100 and rate rows to the larger value', () => {
    expect(rowScale('pct', 30, 60)).toBe(100);
    expect(rowScale('rate', 3, 6)).toBe(6);
    expect(rowScale('rate', null, null)).toBe(1);
  });

  it('measures opponent quality only over opponents it can match', () => {
    const recent = lastN(history, 5);
    expect(opponentQuality(recent, new Set(['1', '3']))).toEqual({ ranked: 2, total: 4 });
    expect(opponentQuality([{ date: d('2020-01-01'), result: 'W' }], new Set())).toBeNull();
  });
});
