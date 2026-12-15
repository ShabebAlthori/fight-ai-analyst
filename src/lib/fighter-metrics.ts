/** Pure helpers for fighter summaries and comparisons (no I/O; unit-tested). */

export type HistoryLike = {
  date: Date;
  result: string | null; // 'W' | 'L' | 'D' | 'NC' | null (upcoming)
  opponentName?: string | null;
  opponentExternalId?: string | null;
  method?: string | null;
  eventName?: string;
};

/** Completed bouts, newest first. */
export function completedBouts<T extends HistoryLike>(history: T[]): T[] {
  return history.filter((h) => h.result && ['W', 'L', 'D', 'NC'].includes(h.result)).sort((a, b) => b.date.getTime() - a.date.getTime());
}

/** Current streak: consecutive wins or losses from the most recent bout (draws / NCs end it). */
export function currentStreak(history: HistoryLike[]): { kind: 'W' | 'L'; count: number } | null {
  const done = completedBouts(history);
  if (!done.length) return null;
  const first = done[0].result;
  if (first !== 'W' && first !== 'L') return null;
  let n = 0;
  for (const h of done) {
    if (h.result === first) n++;
    else break;
  }
  return { kind: first, count: n };
}

export function lastN<T extends HistoryLike>(history: T[], n = 5): T[] {
  return completedBouts(history).slice(0, n);
}

export type MetricKey =
  | 'sigStrikesLandedPerMin'
  | 'sigStrikeAccuracy'
  | 'sigStrikesAbsorbedPerMin'
  | 'sigStrikeDefense'
  | 'takedownAvg'
  | 'takedownAccuracy'
  | 'takedownDefense'
  | 'submissionAvg'
  | 'koPercentage'
  | 'decisionPercentage';

export interface MetricDef {
  key: MetricKey;
  label: string; // message key under `fighter`
  kind: 'pct' | 'rate';
  group: 'striking' | 'grappling' | 'finishing';
  lowerIsBetter?: boolean;
  /** Edge-less metrics describe style rather than quality (e.g. decision rate). */
  neutral?: boolean;
}

export const METRICS: MetricDef[] = [
  { key: 'sigStrikesLandedPerMin', label: 'slpm', kind: 'rate', group: 'striking' },
  { key: 'sigStrikeAccuracy', label: 'strAcc', kind: 'pct', group: 'striking' },
  { key: 'sigStrikesAbsorbedPerMin', label: 'sapm', kind: 'rate', group: 'striking', lowerIsBetter: true },
  { key: 'sigStrikeDefense', label: 'strDef', kind: 'pct', group: 'striking' },
  { key: 'takedownAvg', label: 'tdAvg', kind: 'rate', group: 'grappling' },
  { key: 'takedownAccuracy', label: 'tdAcc', kind: 'pct', group: 'grappling' },
  { key: 'takedownDefense', label: 'tdDef', kind: 'pct', group: 'grappling' },
  { key: 'submissionAvg', label: 'subAvg', kind: 'rate', group: 'grappling' },
  { key: 'koPercentage', label: 'koPct', kind: 'pct', group: 'finishing' },
  { key: 'decisionPercentage', label: 'decPct', kind: 'pct', group: 'finishing', neutral: true },
];

/** Which side has the edge on a metric; null when either value is missing, values tie, or the metric is neutral. */
export function edge(def: Pick<MetricDef, 'lowerIsBetter' | 'neutral'>, a: number | null | undefined, b: number | null | undefined): 'a' | 'b' | null {
  if (def.neutral || a == null || b == null || Math.abs(a - b) < 1e-9) return null;
  const aBetter = def.lowerIsBetter ? a < b : a > b;
  return aBetter ? 'a' : 'b';
}

/** Scale for a paired-bar row: percentages share a fixed 0–100 scale, rates scale to the larger value. */
export function rowScale(kind: 'pct' | 'rate', a: number | null | undefined, b: number | null | undefined) {
  if (kind === 'pct') return 100;
  const m = Math.max(a ?? 0, b ?? 0);
  return m > 0 ? m : 1;
}

/** Share of recent opponents that appear in the current rankings. Null when opponents cannot be matched. */
export function opponentQuality(recent: HistoryLike[], rankedExternalIds: Set<string>) {
  const known = recent.filter((h) => h.opponentExternalId);
  if (!known.length) return null;
  const ranked = known.filter((h) => rankedExternalIds.has(h.opponentExternalId!)).length;
  return { ranked, total: known.length };
}
