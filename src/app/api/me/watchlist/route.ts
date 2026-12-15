import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, schema as s } from '@/lib/db/client';
import { ensureUser } from '@/lib/user/session';
import { error, json, limit, parseBody, sameOrigin } from '@/lib/api';

const Body = z.object({ fightId: z.number().int().positive(), on: z.boolean() });

export async function POST(req: Request) {
  if (!sameOrigin(req)) return error(403, 'forbidden');
  const limited = limit(req, 'watch', 60);
  if (limited) return limited;
  const body = await parseBody(req, Body);
  if (!body) return error(400, 'invalid_body');
  const db = await getDb();
  const fight = await db.query.fights.findFirst({ where: eq(s.fights.id, body.fightId), columns: { id: true } });
  if (!fight) return error(404, 'not_found');
  const user = await ensureUser();
  if (body.on) await db.insert(s.watchlist).values({ userId: user.id, fightId: body.fightId }).onConflictDoNothing();
  else await db.delete(s.watchlist).where(and(eq(s.watchlist.userId, user.id), eq(s.watchlist.fightId, body.fightId)));
  return json({ ok: true, on: body.on });
}
