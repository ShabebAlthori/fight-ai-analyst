import 'server-only';
import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { and, eq, sql } from 'drizzle-orm';
import { getDb, schema as s } from '../db/client';
import { getAuthUser } from './supabase';

export const GUEST_COOKIE = 'ufchub_uid';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface CurrentUser {
  id: string;
  kind: 'guest' | 'account';
  email: string | null;
}

/**
 * Resolves the current user without creating anything (safe in Server Components).
 * Account users are resolved only through a verified Supabase session — never by cookie alone.
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const db = await getDb();
  const auth = await getAuthUser();
  if (auth) {
    const row = await db.query.users.findFirst({ where: eq(s.users.authUserId, auth.id) });
    if (row) return { id: row.id, kind: 'account', email: row.email };
  }
  const store = await cookies();
  const uid = store.get(GUEST_COOKIE)?.value;
  if (!uid || !UUID_RE.test(uid)) return null;
  const row = await db.query.users.findFirst({ where: and(eq(s.users.id, uid), eq(s.users.kind, 'guest')) });
  return row ? { id: row.id, kind: 'guest', email: null } : null;
}

/**
 * Resolves or creates the current user (Route Handlers / Server Actions only, where cookies are writable).
 * Signing in merges the guest profile into the account.
 */
export async function ensureUser(): Promise<CurrentUser> {
  const db = await getDb();
  const store = await cookies();
  const auth = await getAuthUser();
  const guestId = store.get(GUEST_COOKIE)?.value;

  if (auth) {
    let row = await db.query.users.findFirst({ where: eq(s.users.authUserId, auth.id) });
    if (!row) {
      [row] = await db.insert(s.users).values({ kind: 'account', authUserId: auth.id, email: auth.email ?? null }).returning();
      await db.insert(s.userPreferences).values({ userId: row.id }).onConflictDoNothing();
    }
    if (guestId && UUID_RE.test(guestId) && guestId !== row.id) {
      await mergeGuestInto(guestId, row.id);
      store.delete(GUEST_COOKIE);
    }
    return { id: row.id, kind: 'account', email: row.email };
  }

  if (guestId && UUID_RE.test(guestId)) {
    const row = await db.query.users.findFirst({ where: and(eq(s.users.id, guestId), eq(s.users.kind, 'guest')) });
    if (row) {
      await db.update(s.users).set({ lastSeenAt: new Date() }).where(eq(s.users.id, row.id));
      return { id: row.id, kind: 'guest', email: null };
    }
  }
  const id = crypto.randomUUID();
  await db.insert(s.users).values({ id, kind: 'guest' });
  await db.insert(s.userPreferences).values({ userId: id }).onConflictDoNothing();
  store.set(GUEST_COOKIE, id, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 400,
  });
  return { id, kind: 'guest', email: null };
}

async function mergeGuestInto(guestId: string, accountId: string) {
  const db = await getDb();
  const guest = await db.query.users.findFirst({ where: and(eq(s.users.id, guestId), eq(s.users.kind, 'guest')) });
  if (!guest) return;
  await db.execute(sql`insert into favorites (user_id, entity_type, entity_id, created_at)
    select ${accountId}, entity_type, entity_id, created_at from favorites where user_id = ${guestId} on conflict do nothing`);
  await db.execute(sql`insert into watchlist (user_id, fight_id, created_at)
    select ${accountId}, fight_id, created_at from watchlist where user_id = ${guestId} on conflict do nothing`);
  await db.execute(sql`insert into recently_viewed (user_id, fighter_id, viewed_at)
    select ${accountId}, fighter_id, viewed_at from recently_viewed where user_id = ${guestId} on conflict do nothing`);
  await db.delete(s.users).where(eq(s.users.id, guestId));
}
