/**
 * Locale-aware formatting. All event times are displayed in Saudi Arabia time (Asia/Riyadh).
 * Arabic uses Arabic month/day names with the Gregorian calendar and Western digits, which is
 * the common convention in Saudi sports media for fight records and statistics.
 */
export const TIME_ZONE = 'Asia/Riyadh';

export function intlLocale(locale: string) {
  return locale === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-US';
}

const cache = new Map<string, Intl.DateTimeFormat>();
function dtf(locale: string, opts: Intl.DateTimeFormatOptions) {
  const key = locale + JSON.stringify(opts);
  let f = cache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(intlLocale(locale), { timeZone: TIME_ZONE, ...opts });
    cache.set(key, f);
  }
  return f;
}

type D = Date | string | number;
const toDate = (d: D) => (d instanceof Date ? d : new Date(d));

export function formatDate(d: D, locale: string) {
  return dtf(locale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(toDate(d));
}
export function formatDateLong(d: D, locale: string) {
  return dtf(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(toDate(d));
}
export function formatShortDate(d: D, locale: string) {
  return dtf(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(toDate(d));
}
export function formatTime(d: D, locale: string) {
  return dtf(locale, { hour: 'numeric', minute: '2-digit' }).format(toDate(d));
}
export function formatDateTime(d: D, locale: string) {
  return dtf(locale, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(toDate(d));
}
export function formatMonthYear(d: D, locale: string) {
  return dtf(locale, { month: 'long', year: 'numeric' }).format(toDate(d));
}

/** Calendar parts (year, month 1-12, day) of an instant in Riyadh time. */
export function riyadhParts(d: D) {
  const parts = dtf('en', { year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', hourCycle: 'h23' }).formatToParts(toDate(d));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour') };
}

/** Riyadh is UTC+3 all year (no DST). */
export const RIYADH_OFFSET_MS = 3 * 3600e3;

/** UTC instant of 00:00 Riyadh time on the given calendar day. */
export function riyadhMidnight(year: number, month: number, day: number) {
  return new Date(Date.UTC(year, month - 1, day) - RIYADH_OFFSET_MS);
}

export function formatNumber(n: number | null | undefined, locale: string, digits = 0) {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  return new Intl.NumberFormat(intlLocale(locale), { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(n);
}

export function formatPercent(n: number | null | undefined, locale: string) {
  if (n === null || n === undefined) return '—';
  return `${formatNumber(n, locale, n % 1 === 0 ? 0 : 1)}%`;
}

export function formatRelative(d: D, locale: string, now = Date.now()) {
  const diff = toDate(d).getTime() - now;
  const rtf = new Intl.RelativeTimeFormat(intlLocale(locale), { numeric: 'auto' });
  const abs = Math.abs(diff);
  if (abs < 60e3) return rtf.format(Math.round(diff / 1e3), 'second');
  if (abs < 3600e3) return rtf.format(Math.round(diff / 60e3), 'minute');
  if (abs < 864e5) return rtf.format(Math.round(diff / 3600e3), 'hour');
  if (abs < 30 * 864e5) return rtf.format(Math.round(diff / 864e5), 'day');
  if (abs < 365 * 864e5) return rtf.format(Math.round(diff / (30 * 864e5)), 'month');
  return rtf.format(Math.round(diff / (365 * 864e5)), 'year');
}

/** Splits a duration into days/hours/minutes/seconds for countdowns. */
export function countdownParts(targetMs: number, nowMs: number) {
  const total = Math.max(0, targetMs - nowMs);
  return {
    total,
    days: Math.floor(total / 864e5),
    hours: Math.floor((total % 864e5) / 3600e3),
    minutes: Math.floor((total % 3600e3) / 60e3),
    seconds: Math.floor((total % 60e3) / 1e3),
  };
}

export function inchesToCm(inches: number | null | undefined) {
  return inches == null ? null : Math.round(inches * 2.54);
}

export function formatHeight(inches: number | null | undefined, locale: string) {
  if (inches == null) return '—';
  const ft = Math.floor(inches / 12);
  const inch = Math.round(inches % 12);
  return locale === 'ar' ? `${inchesToCm(inches)} سم` : `${ft}′ ${inch}″ (${inchesToCm(inches)} cm)`;
}

export function formatReach(inches: number | null | undefined, locale: string) {
  if (inches == null) return '—';
  return locale === 'ar' ? `${inchesToCm(inches)} سم` : `${formatNumber(inches, locale, inches % 1 ? 1 : 0)}″ (${inchesToCm(inches)} cm)`;
}

export function ageFrom(birthDate: string | null | undefined, now = new Date()) {
  if (!birthDate) return null;
  const b = new Date(`${birthDate}T00:00:00Z`);
  let age = now.getUTCFullYear() - b.getUTCFullYear();
  const m = now.getUTCMonth() - b.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < b.getUTCDate())) age--;
  return age;
}
