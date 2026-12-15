import 'server-only';
import { desc, eq, ilike, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { getDb, schema as s } from '../db/client';
import { normalizeName } from '../text';
import { quickFighterSearch } from './fighters';

const fa = alias(s.fighters, 'fa');
const fb = alias(s.fighters, 'fb');

function fightCondition(n: string, like: string) {
  const parts = n.split(/\s+(?:vs|v)\s+/);
  if (parts.length === 2 && parts[0] && parts[1]) {
    const [x, y] = parts.map((p) => `%${p}%`);
    return or(
      sql`${fa.searchName} ilike ${x} and ${fb.searchName} ilike ${y}`,
      sql`${fa.searchName} ilike ${y} and ${fb.searchName} ilike ${x}`,
    );
  }
  return or(ilike(fa.searchName, like), ilike(fb.searchName, like));
}

export async function globalSearch(q: string, limit = 6) {
  const term = q.trim();
  if (term.length < 2) return { fighters: [], events: [], fights: [], videos: [], news: [] };
  const n = normalizeName(term);
  const like = `%${n}%`;
  const db = await getDb();
  const [fighters, events, fights, videos, news] = await Promise.all([
    quickFighterSearch(term, limit),
    db
      .select({ id: s.events.id, slug: s.events.slug, name: s.events.name, startsAt: s.events.startsAt, status: s.events.status })
      .from(s.events)
      .where(ilike(s.events.searchText, like))
      .orderBy(sql`abs(extract(epoch from ${s.events.startsAt} - now()))`)
      .limit(limit),
    db
      .select({
        id: s.fights.id,
        eventSlug: s.events.slug,
        eventName: s.events.name,
        date: s.events.startsAt,
        a: fa.fullName,
        b: fb.fullName,
        status: s.fights.status,
      })
      .from(s.fights)
      .innerJoin(s.events, eq(s.events.id, s.fights.eventId))
      .innerJoin(fa, eq(fa.id, s.fights.fighterAId))
      .innerJoin(fb, eq(fb.id, s.fights.fighterBId))
      .where(fightCondition(n, like))
      .orderBy(desc(s.events.startsAt))
      .limit(limit),
    db
      .select({ id: s.videos.id, title: s.videos.title, url: s.videos.url, thumbnailUrl: s.videos.thumbnailUrl, publishedAt: s.videos.publishedAt })
      .from(s.videos)
      .where(ilike(s.videos.searchText, like))
      .orderBy(desc(s.videos.publishedAt))
      .limit(limit),
    db
      .select({ id: s.newsArticles.id, headline: s.newsArticles.headline, url: s.newsArticles.url, publishedAt: s.newsArticles.publishedAt, sourceId: s.newsArticles.sourceId })
      .from(s.newsArticles)
      .where(ilike(s.newsArticles.searchText, like))
      .orderBy(desc(s.newsArticles.publishedAt))
      .limit(limit),
  ]);
  return { fighters, events, fights, videos, news };
}

export type SearchResults = Awaited<ReturnType<typeof globalSearch>>;
