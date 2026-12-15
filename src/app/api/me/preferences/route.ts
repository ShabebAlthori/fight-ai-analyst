import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, schema as s } from '@/lib/db/client';
import { ensureUser, getCurrentUser } from '@/lib/user/session';
import { getPreferences } from '@/lib/user/data';
import { DIVISIONS } from '@/lib/divisions';
import { error, json, limit, parseBody, sameOrigin } from '@/lib/api';

const DIV_IDS = DIVISIONS.map((d) => d.id) as [string, ...string[]];

const Patch = z
  .object({
    locale: z.enum(['en', 'ar']),
    favoriteDivisions: z.array(z.enum(DIV_IDS)).max(DIV_IDS.length),
    notifyEventReminders: z.boolean(),
    notifyFavoriteFighterBookings: z.boolean(),
    notifyCancellations: z.boolean(),
    notifyResults: z.boolean(),
    notifyAnnouncements: z.boolean(),
    browserNotifications: z.boolean(),
    reminderLeadHours: z.union([z.literal(1), z.literal(3), z.literal(6), z.literal(12), z.literal(24), z.literal(48)]),
  })
  .partial()
  .strict();

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return json({ preferences: null });
  return json({ preferences: (await getPreferences(user.id)) ?? null });
}

export async function PATCH(req: Request) {
  if (!sameOrigin(req)) return error(403, 'forbidden');
  const limited = limit(req, 'prefs', 60);
  if (limited) return limited;
  const body = await parseBody(req, Patch);
  if (!body || Object.keys(body).length === 0) return error(400, 'invalid_body');
  // Changing only the language should not create a guest profile.
  if (Object.keys(body).length === 1 && body.locale) {
    const existing = await getCurrentUser();
    if (!existing) return json({ ok: true, stored: false });
  }
  const user = await ensureUser();
  const db = await getDb();
  const set = { ...body, ...(body.favoriteDivisions ? { favoriteDivisions: [...new Set(body.favoriteDivisions)] } : {}), updatedAt: new Date() };
  await db
    .insert(s.userPreferences)
    .values({ userId: user.id, ...set })
    .onConflictDoUpdate({ target: s.userPreferences.userId, set });
  const prefs = await db.query.userPreferences.findFirst({ where: eq(s.userPreferences.userId, user.id) });
  return json({ ok: true, stored: true, preferences: prefs });
}
