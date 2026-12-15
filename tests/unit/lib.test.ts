import { describe, expect, it } from 'vitest';
import en from '@/messages/en.json';
import ar from '@/messages/ar.json';
import { buildIcs, escapeIcs, foldLine, googleCalendarUrl, icsDate, toCalendarEvent } from '@/lib/ics';
import { addDays, dayKey, dayOfInstant, monthGrid, parseDay, range, shiftMonth, todayRiyadh, weekOf, weekday } from '@/lib/calendar';
import { ageFrom, countdownParts, formatHeight, formatNumber, formatPercent, formatTime, riyadhMidnight, riyadhParts } from '@/lib/format';
import { classifyConfirmation, classifyNews, classifyVideo } from '@/lib/classify';
import { normalizeName, parseHeightInches, parseRecord, slugify, stripHtml } from '@/lib/text';
import { divisionFromLabel } from '@/lib/divisions';

type Tree = { [k: string]: string | Tree };
function leaves(t: Tree, prefix = ''): Map<string, string> {
  const out = new Map<string, string>();
  for (const [k, v] of Object.entries(t)) {
    if (typeof v === 'string') out.set(prefix + k, v);
    else for (const [kk, vv] of leaves(v, `${prefix}${k}.`)) out.set(kk, vv);
  }
  return out;
}
const placeholders = (s: string) =>
  [...s.matchAll(/\{(\w+)/g)].map((m) => m[1]).sort();

describe('i18n catalogues', () => {
  const E = leaves(en as Tree);
  const A = leaves(ar as Tree);

  it('have the same keys in English and Arabic', () => {
    expect([...E.keys()].filter((k) => !A.has(k))).toEqual([]);
    expect([...A.keys()].filter((k) => !E.has(k))).toEqual([]);
  });

  it('use the same placeholders in both languages', () => {
    const mismatched = [...E.keys()].filter((k) => {
      const pe = new Set(placeholders(E.get(k)!));
      const pa = new Set(placeholders(A.get(k)!));
      return [...pe].some((x) => !pa.has(x)) || [...pa].some((x) => !pe.has(x));
    });
    expect(mismatched).toEqual([]);
  });

  it('have no empty strings', () => {
    expect([...E, ...A].filter(([, v]) => !v.trim()).map(([k]) => k)).toEqual([]);
  });
});

describe('ICS', () => {
  it('formats UTC timestamps', () => {
    expect(icsDate(new Date('2026-12-13T19:00:00.000Z'))).toBe('20261213T190000Z');
  });

  it('escapes text per RFC 5545', () => {
    expect(escapeIcs('a;b,c\\d\ne')).toBe('a\\;b\\,c\\\\d\\ne');
  });

  it('folds long lines at 75 octets without splitting characters', () => {
    const line = `SUMMARY:${'نزال '.repeat(30)}`;
    const folded = foldLine(line);
    for (const part of folded.split('\r\n')) expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(75);
    expect(folded.split('\r\n').map((p, i) => (i ? p.slice(1) : p)).join('')).toBe(line);
  });

  const ev = toCalendarEvent(
    {
      externalId: '600057',
      name: 'UFC 323: Dvalishvili vs. Yan 2',
      startsAt: new Date('2026-12-06T23:00:00Z'),
      status: 'scheduled',
      slug: 'ufc-323',
      venue: { name: 'T-Mobile Arena', city: 'Las Vegas', country: 'USA' },
      fights: [
        { isMainEvent: true, scheduledAt: new Date('2026-12-07T05:00:00Z'), fighterA: { fullName: 'Merab Dvalishvili' }, fighterB: { fullName: 'Petr Yan' } },
        { isMainEvent: false, scheduledAt: new Date('2026-12-06T23:00:00Z'), fighterA: { fullName: 'A' }, fighterB: { fullName: 'B' } },
      ],
    },
    'https://example.com/',
  );

  it('builds an event spanning the card with location and link', () => {
    expect(ev.uid).toBe('event-600057@ufchub');
    expect(ev.end.toISOString()).toBe('2026-12-07T07:00:00.000Z');
    expect(ev.location).toBe('T-Mobile Arena, Las Vegas, USA');
    expect(ev.url).toBe('https://example.com/en/events/ufc-323');
    expect(ev.description).toContain('Merab Dvalishvili vs Petr Yan');
  });

  it('marks cancelled and postponed events', () => {
    expect(toCalendarEvent({ externalId: '1', name: 'x', startsAt: new Date(), status: 'cancelled', slug: 'x' }, 'https://e.x').status).toBe('CANCELLED');
    expect(toCalendarEvent({ externalId: '1', name: 'x', startsAt: new Date(), status: 'postponed', slug: 'x' }, 'https://e.x').status).toBe('TENTATIVE');
  });

  it('produces a well-formed calendar', () => {
    const ics = buildIcs([ev]);
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('DTSTART:20261206T230000Z');
    expect(ics).toContain('SUMMARY:UFC 323: Dvalishvili vs. Yan 2');
    expect(ics).toContain('LOCATION:T-Mobile Arena\\, Las Vegas\\, USA');
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
  });

  it('builds a Google Calendar link in Riyadh time', () => {
    const url = new URL(googleCalendarUrl(ev));
    expect(url.hostname).toBe('calendar.google.com');
    expect(url.searchParams.get('dates')).toBe('20261206T230000Z/20261207T070000Z');
    expect(url.searchParams.get('ctz')).toBe('Asia/Riyadh');
  });
});

describe('Riyadh time', () => {
  it('converts instants to Riyadh calendar parts (UTC+3)', () => {
    expect(riyadhParts(new Date('2026-12-13T22:30:00Z'))).toEqual({ year: 2026, month: 12, day: 14, hour: 1 });
    expect(riyadhMidnight(2026, 12, 14).toISOString()).toBe('2026-12-13T21:00:00.000Z');
  });

  it('formats times in Riyadh for both locales', () => {
    const d = new Date('2026-12-07T05:00:00Z');
    expect(formatTime(d, 'en')).toMatch(/8:00\s?AM/);
    expect(formatTime(d, 'ar')).toMatch(/8:00/);
  });

  it('uses Western digits in Arabic', () => {
    expect(formatNumber(1234.5, 'ar', 1)).toMatch(/^1.?234.5$/);
    expect(formatPercent(52.1, 'ar')).toContain('52');
  });

  it('splits countdowns and never goes negative', () => {
    expect(countdownParts(Date.UTC(2026, 0, 2, 3, 4, 5), Date.UTC(2026, 0, 1))).toMatchObject({ days: 1, hours: 3, minutes: 4, seconds: 5 });
    expect(countdownParts(0, 1000)).toMatchObject({ total: 0, days: 0, seconds: 0 });
  });

  it('computes age on the birthday boundary', () => {
    expect(ageFrom('1990-12-14', new Date('2026-12-14T00:00:00Z'))).toBe(36);
    expect(ageFrom('1990-12-15', new Date('2026-12-14T00:00:00Z'))).toBe(35);
    expect(ageFrom(null)).toBeNull();
  });

  it('formats height in feet/inches (en) and centimetres (ar)', () => {
    expect(formatHeight(71, 'en')).toBe('5′ 11″ (180 cm)');
    expect(formatHeight(71, 'ar')).toBe('180 سم');
  });
});

describe('calendar arithmetic', () => {
  it('builds Sunday-first month grids', () => {
    const g = monthGrid({ y: 2026, m: 12, d: 1 });
    expect(g.every((w) => w.length === 7)).toBe(true);
    expect(weekday(g[0][0])).toBe(0);
    expect(dayKey(g[0][2])).toBe('2026-12-01'); // Dec 1 2026 is a Tuesday
    expect(g.flat().filter((d) => d.inMonth)).toHaveLength(31);
  });

  it('handles month and year boundaries', () => {
    expect(shiftMonth({ y: 2026, m: 12, d: 14 }, 1)).toEqual({ y: 2027, m: 1, d: 1 });
    expect(shiftMonth({ y: 2026, m: 1, d: 14 }, -1)).toEqual({ y: 2025, m: 12, d: 1 });
    expect(addDays({ y: 2028, m: 2, d: 28 }, 1)).toEqual({ y: 2028, m: 2, d: 29 });
    expect(weekOf({ y: 2026, m: 12, d: 14 }).map(dayKey)[0]).toBe('2026-12-13');
  });

  it('rejects invalid day strings', () => {
    const fb = { y: 2026, m: 1, d: 1 };
    expect(parseDay('2026-02-30', fb)).toBe(fb);
    expect(parseDay('1900-01-01', fb)).toBe(fb);
    expect(parseDay('2026-02-28', fb)).toEqual({ y: 2026, m: 2, d: 28 });
    expect(parseDay(undefined, fb)).toBe(fb);
  });

  it('maps instants and ranges to Riyadh days', () => {
    expect(dayOfInstant(new Date('2026-12-13T21:30:00Z'))).toEqual({ y: 2026, m: 12, d: 14 });
    expect(todayRiyadh(new Date('2026-12-13T20:59:00Z'))).toEqual({ y: 2026, m: 12, d: 13 });
    const r = range({ y: 2026, m: 12, d: 1 }, { y: 2027, m: 1, d: 1 });
    expect(r.from.toISOString()).toBe('2026-11-30T21:00:00.000Z');
    expect(r.to.toISOString()).toBe('2026-12-31T21:00:00.000Z');
  });
});

describe('classification', () => {
  it('labels videos by title', () => {
    expect(classifyVideo('UFC 323 Ceremonial Weigh-In')).toBe('weigh_ins');
    expect(classifyVideo('Every Knockout from 2026')).toBe('knockouts');
    expect(classifyVideo('Free Fight: Classic Rivalry')).toBe('classic_fights');
    expect(classifyVideo('Something unrelated')).toBe('other');
  });

  it('labels news by headline', () => {
    expect(classifyNews('Fighter X withdraws from UFC 324 with injury')).toBe('withdrawal');
    expect(classifyNews('Y steps in on short notice')).toBe('replacement');
    expect(classifyNews('Updated UFC rankings: big movement at lightweight')).toBe('rankings');
  });

  it('never presents reports as confirmed', () => {
    expect(classifyConfirmation('Title fight reportedly in the works for March', null, false)).toBe('report');
    expect(classifyConfirmation('UFC officially announces Paris card', null, false)).toBe('confirmed');
    expect(classifyConfirmation('Anything', null, true)).toBe('official');
    expect(classifyConfirmation('Breakdown of the main event', null, false)).toBe('coverage');
  });
});

describe('text helpers', () => {
  it('normalizes names for search', () => {
    expect(normalizeName('José Aldo')).toBe('jose aldo');
    expect(slugify("Sean O'Malley")).toBe('sean-omalley');
  });

  it('parses records, heights and HTML', () => {
    expect(parseRecord('25–3–1 (1 NC)')).toEqual({ wins: 25, losses: 3, draws: 1, noContests: 1 });
    expect(parseRecord('nope')).toBeNull();
    expect(parseHeightInches(`5' 11"`)).toBe(71);
    expect(stripHtml('<p>A &amp; B</p>')).toBe('A & B');
  });

  it('maps provider weight-class labels to divisions', () => {
    expect(divisionFromLabel("Women's Bantamweight")).toBe('womens-bantamweight');
    expect(divisionFromLabel('W Strawweight')).toBe('womens-strawweight');
    expect(divisionFromLabel('Light Heavyweight')).toBe('light-heavyweight');
    expect(divisionFromLabel('Catch Weight')).toBeNull();
  });
});
