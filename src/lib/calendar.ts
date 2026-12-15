/** Calendar-day arithmetic in the Riyadh time zone (pure; unit-tested). */
import { riyadhMidnight, riyadhParts } from './format';

export type Day = { y: number; m: number; d: number };

const utc = (x: Day) => Date.UTC(x.y, x.m - 1, x.d);
const fromUtc = (ms: number): Day => {
  const dt = new Date(ms);
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
};

export const dayKey = (x: Day) => `${x.y}-${String(x.m).padStart(2, '0')}-${String(x.d).padStart(2, '0')}`;
export const addDays = (x: Day, n: number) => fromUtc(utc(x) + n * 864e5);
export const weekday = (x: Day) => new Date(utc(x)).getUTCDay(); // 0 = Sunday

export function todayRiyadh(now = new Date()): Day {
  const p = riyadhParts(now);
  return { y: p.year, m: p.month, d: p.day };
}

export function parseDay(s: string | undefined, fallback: Day): Day {
  const m = s?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return fallback;
  const x = { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
  const back = fromUtc(utc(x));
  return dayKey(back) === s && x.y >= 1993 && x.y <= 2100 ? x : fallback;
}

/** Weeks (Sunday-first) covering the month of `x`; days outside the month are flagged. */
export function monthGrid(x: Day): (Day & { inMonth: boolean })[][] {
  const first = { y: x.y, m: x.m, d: 1 };
  const start = addDays(first, -weekday(first));
  const weeks: (Day & { inMonth: boolean })[][] = [];
  let cur = start;
  do {
    const week = Array.from({ length: 7 }, (_, i) => {
      const d = addDays(cur, i);
      return { ...d, inMonth: d.m === x.m };
    });
    weeks.push(week);
    cur = addDays(cur, 7);
  } while (cur.m === x.m && cur.y === x.y);
  return weeks;
}

export function weekOf(x: Day): Day[] {
  const start = addDays(x, -weekday(x));
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function shiftMonth(x: Day, n: number): Day {
  const total = x.y * 12 + (x.m - 1) + n;
  return { y: Math.floor(total / 12), m: (total % 12) + 1, d: 1 };
}

/** UTC instants bounding [from, to) Riyadh days. */
export function range(from: Day, toExclusive: Day) {
  return { from: riyadhMidnight(from.y, from.m, from.d), to: riyadhMidnight(toExclusive.y, toExclusive.m, toExclusive.d) };
}

/** Riyadh calendar day an instant falls on. */
export function dayOfInstant(d: Date): Day {
  const p = riyadhParts(d);
  return { y: p.year, m: p.month, d: p.day };
}
