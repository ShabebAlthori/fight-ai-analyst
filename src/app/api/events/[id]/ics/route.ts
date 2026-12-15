import { getEventById } from '@/lib/data/events';
import { buildIcs, toCalendarEvent } from '@/lib/ics';
import { env } from '@/lib/env';
import { error } from '@/lib/api';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) return error(400, 'invalid_id');
  const ev = await getEventById(n);
  if (!ev) return error(404, 'not_found');
  const locale = new URL(req.url).searchParams.get('locale') === 'ar' ? 'ar' : 'en';
  const body = buildIcs([toCalendarEvent(ev, env.siteUrl, locale)], ev.name);
  return new Response(body, {
    headers: {
      'content-type': 'text/calendar; charset=utf-8',
      'content-disposition': `attachment; filename="${ev.slug}.ics"`,
      'cache-control': 'public, max-age=300',
    },
  });
}
