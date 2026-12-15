import { upcomingForIcs } from '@/lib/data/events';
import { buildIcs, toCalendarEvent } from '@/lib/ics';
import { env } from '@/lib/env';
import { limit } from '@/lib/api';

/** Subscribable ICS feed of all upcoming events (calendar apps poll this URL). */
export async function GET(req: Request) {
  const limited = limit(req, 'ics', 60);
  if (limited) return limited;
  const locale = new URL(req.url).searchParams.get('locale') === 'ar' ? 'ar' : 'en';
  const events = await upcomingForIcs();
  const body = buildIcs(
    events.map((e) => toCalendarEvent(e, env.siteUrl, locale)),
    'UFC HUB — UFC events',
  );
  return new Response(body, {
    headers: {
      'content-type': 'text/calendar; charset=utf-8',
      'content-disposition': 'inline; filename="ufc-hub.ics"',
      'cache-control': 'public, max-age=900',
    },
  });
}
