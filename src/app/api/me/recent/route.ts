import { and, desc, eq, notInArray } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, schema as s } from '@/lib/db/client';
import { ensureUser } from '@/lib/user/session';
import { error, json, limit, parseBody, sameOrigin } from '@/lib/api';

const Body = z.object({ fighterId: z.number().int().positive() });
const KEEP = 30;

export async function POST(req: Request) {
  if (!sameOrigin(req)) return error(403, 'forbidden');
  const limited = limit(req, 'recent', 60);
  if (limited) return limited;
  const body = await parseBody(req, Body);
  if (!body) return error(400, 'invalid_body');
  const db = await getDb();
  const fighter = await db.query.fighters.findFirst({ where: eq(s.fighters.id, body.fighterId), columns: { id: true } });
  if (!fighter) return error(404, 'not_found');
  const user = await ensureUser();
  await db
    .insert(s.recentlyViewed)
    .values({ userId: user.id, fighterId: body.fighterId, viewedAt: new Date() })
    .onConflictDoUpdate({ target: [s.recentlyViewed.userId, s.recentlyViewed.fighterId], set: { viewedAt: new Date() } });
  // Keep the list short.
  const keep = await db
    .select({ id: s.recentlyViewed.fighterId })
    .from(s.recentlyViewed)
    .where(eq(s.recentlyViewed.userId, user.id))
    .orderBy(desc(s.recentlyViewed.viewedAt))
    .limit(KEEP);
  if (keep.length === KEEP) {
    await db.delete(s.recentlyViewed).where(and(eq(s.recentlyViewed.userId, user.id), notInArray(s.recentlyViewed.fighterId, keep.map((k) => k.id))));
  }
  return json({ ok: true });
}

export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return error(403, 'forbidden');
  const user = await ensureUser();
  const db = await getDb();
  await db.delete(s.recentlyViewed).where(eq(s.recentlyViewed.userId, user.id));
  return json({ ok: true });
}
