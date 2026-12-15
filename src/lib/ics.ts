/** iCalendar (RFC 5545) generation and Google Calendar links. */

export interface CalendarEvent {
  uid: string;
  title: string;
  start: Date;
  end: Date;
  location?: string | null;
  description?: string | null;
  url?: string | null;
  updatedAt?: Date | null;
  status?: 'CONFIRMED' | 'CANCELLED' | 'TENTATIVE';
}

export function icsDate(d: Date) {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

export function escapeIcs(s: string) {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Folds lines longer than 75 octets (RFC 5545 §3.1). */
export function foldLine(line: string) {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const out: string[] = [];
  let current = '';
  let size = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (size + n > (out.length ? 74 : 75)) {
      out.push(current);
      current = '';
      size = 0;
    }
    current += ch;
    size += n;
  }
  out.push(current);
  return out.join('\r\n ');
}

export function buildIcs(events: CalendarEvent[], calName = 'UFC HUB') {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//UFC HUB//Events//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcs(calName)}`,
    'X-WR-TIMEZONE:Asia/Riyadh',
    'REFRESH-INTERVAL;VALUE=DURATION:PT6H',
  ];
  const stamp = icsDate(new Date());
  for (const e of events) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${e.uid}`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${icsDate(e.start)}`,
      `DTEND:${icsDate(e.end)}`,
      `SUMMARY:${escapeIcs(e.title)}`,
    );
    if (e.location) lines.push(`LOCATION:${escapeIcs(e.location)}`);
    if (e.description) lines.push(`DESCRIPTION:${escapeIcs(e.description)}`);
    if (e.url) lines.push(`URL:${e.url}`);
    if (e.updatedAt) lines.push(`LAST-MODIFIED:${icsDate(e.updatedAt)}`);
    lines.push(`STATUS:${e.status ?? 'CONFIRMED'}`, 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}

export function googleCalendarUrl(e: CalendarEvent) {
  const p = new URLSearchParams({
    action: 'TEMPLATE',
    text: e.title,
    dates: `${icsDate(e.start)}/${icsDate(e.end)}`,
    ctz: 'Asia/Riyadh',
  });
  if (e.location) p.set('location', e.location);
  if (e.description) p.set('details', e.description + (e.url ? `\n${e.url}` : ''));
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}

/** Calendar entry for an event: from first bout to ~1h after the last scheduled bout (min 3h). */
export function toCalendarEvent(
  ev: {
    externalId: string;
    name: string;
    startsAt: Date;
    status: string;
    slug: string;
    updatedAt?: Date | null;
    venue?: { name: string; city: string | null; state?: string | null; country: string | null } | null;
    fights?: { isMainEvent: boolean; scheduledAt: Date | null; fighterA: { fullName: string } | null; fighterB: { fullName: string } | null }[];
  },
  siteUrl: string,
  locale = 'en',
): CalendarEvent {
  const times = (ev.fights ?? []).map((f) => f.scheduledAt?.getTime() ?? 0).filter(Boolean);
  const lastStart = times.length ? Math.max(...times) : ev.startsAt.getTime();
  const end = new Date(Math.max(lastStart + 3600e3 * 2, ev.startsAt.getTime() + 3 * 3600e3));
  const main = ev.fights?.find((f) => f.isMainEvent);
  const location = ev.venue ? [ev.venue.name, ev.venue.city, ev.venue.country].filter(Boolean).join(', ') : null;
  const desc = [main?.fighterA && main.fighterB ? `${main.fighterA.fullName} vs ${main.fighterB.fullName}` : null, 'Times: Asia/Riyadh (KSA)']
    .filter(Boolean)
    .join('\n');
  return {
    uid: `event-${ev.externalId}@ufchub`,
    title: ev.name,
    start: ev.startsAt,
    end,
    location,
    description: desc,
    url: `${siteUrl.replace(/\/$/, '')}/${locale}/events/${ev.slug}`,
    updatedAt: ev.updatedAt ?? null,
    status: ev.status === 'cancelled' ? 'CANCELLED' : ev.status === 'postponed' ? 'TENTATIVE' : 'CONFIRMED',
  };
}
