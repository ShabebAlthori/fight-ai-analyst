import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, schema as s } from '@/lib/db/client';
import { getCurrentUser } from '@/lib/user/session';
import { error, json, limit, parseBody, sameOrigin } from '@/lib/api';

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return json({ items: [], unread: 0 });
  const unreadOnly = new URL(req.url).searchParams.get('unread') === '1';
  const db = await getDb();
  const where = unreadOnly ? and(eq(s.notifications.userId, user.id), isNull(s.notifications.readAt)) : eq(s.notifications.userId, user.id);
  const items = await db
    .select({ id: s.notifications.id, type: s.notifications.type, params: s.notifications.params, href: s.notifications.href, createdAt: s.notifications.createdAt, readAt: s.notifications.readAt })
    .from(s.notifications)
    .where(where)
    .orderBy(desc(s.notifications.createdAt))
    .limit(50);
  return json({ items }, { headers: { 'cache-control': 'no-store' } });
}

const Body = z.union([z.object({ all: z.literal(true) }), z.object({ ids: z.array(z.number().int().positive()).min(1).max(200) })]);

export async function POST(req: Request) {
  if (!sameOrigin(req)) return error(403, 'forbidden');
  const limited = limit(req, 'notif', 60);
  if (limited) return limited;
  const body = await parseBody(req, Body);
  if (!body) return error(400, 'invalid_body');
  const user = await getCurrentUser();
  if (!user) return json({ ok: true });
  const db = await getDb();
  const base = and(eq(s.notifications.userId, user.id), isNull(s.notifications.readAt));
  await db
    .update(s.notifications)
    .set({ readAt: new Date() })
    .where('all' in body ? base : and(base, inArray(s.notifications.id, body.ids)));
  return json({ ok: true });
}
