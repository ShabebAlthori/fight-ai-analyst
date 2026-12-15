import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, schema as s } from '@/lib/db/client';
import { ensureUser, getCurrentUser } from '@/lib/user/session';
import { error, json, limit, parseBody, sameOrigin } from '@/lib/api';

const Body = z.object({ entityType: z.enum(['fighter', 'event', 'fight']), entityId: z.number().int().positive(), on: z.boolean() });

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return json({ items: [] });
  const db = await getDb();
  const items = await db.select({ entityType: s.favorites.entityType, entityId: s.favorites.entityId }).from(s.favorites).where(eq(s.favorites.userId, user.id));
  return json({ items });
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return error(403, 'forbidden');
  const limited = limit(req, 'fav', 60);
  if (limited) return limited;
  const body = await parseBody(req, Body);
  if (!body) return error(400, 'invalid_body');
  const db = await getDb();
  const table = body.entityType === 'fighter' ? s.fighters : body.entityType === 'event' ? s.events : s.fights;
  const exists = await db.select({ id: table.id }).from(table).where(eq(table.id, body.entityId)).limit(1);
  if (!exists.length) return error(404, 'not_found');
  const user = await ensureUser();
  if (body.on) {
    await db.insert(s.favorites).values({ userId: user.id, entityType: body.entityType, entityId: body.entityId }).onConflictDoNothing();
  } else {
    await db
      .delete(s.favorites)
      .where(and(eq(s.favorites.userId, user.id), eq(s.favorites.entityType, body.entityType), eq(s.favorites.entityId, body.entityId)));
  }
  return json({ ok: true, on: body.on });
}
