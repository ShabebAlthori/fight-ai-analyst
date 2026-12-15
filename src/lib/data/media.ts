import 'server-only';
import { and, count, desc, eq, ilike, inArray, type SQL } from 'drizzle-orm';
import { getDb, schema as s } from '../db/client';
import { normalizeName } from '../text';
import { NEWS_CATEGORIES, VIDEO_CATEGORIES } from '../classify';

export async function listVideos(f: { category?: string; q?: string; page?: number; pageSize?: number }) {
  const db = await getDb();
  const pageSize = f.pageSize ?? 24;
  const page = Math.max(1, f.page ?? 1);
  const conds: SQL[] = [];
  if (f.category && (VIDEO_CATEGORIES as readonly string[]).includes(f.category)) conds.push(eq(s.videos.category, f.category));
  if (f.q && f.q.trim().length >= 2) conds.push(ilike(s.videos.searchText, `%${normalizeName(f.q)}%`));
  const where = conds.length ? and(...conds) : undefined;
  const [{ total }] = await db.select({ total: count() }).from(s.videos).where(where);
  const rows = await db.query.videos.findMany({
    where,
    with: { event: { columns: { name: true, slug: true } } },
    orderBy: desc(s.videos.publishedAt),
    limit: pageSize,
    offset: (page - 1) * pageSize,
  });
  return { rows: await attachVideoFighters(rows), total, page, pageSize };
}

async function attachVideoFighters<T extends { id: number }>(rows: T[]) {
  if (!rows.length) return rows.map((r) => ({ ...r, fighters: [] as { id: number; slug: string; fullName: string }[] }));
  const db = await getDb();
  const links = await db
    .select({ videoId: s.videoFighters.videoId, id: s.fighters.id, slug: s.fighters.slug, fullName: s.fighters.fullName })
    .from(s.videoFighters)
    .innerJoin(s.fighters, eq(s.fighters.id, s.videoFighters.fighterId))
    .where(inArray(s.videoFighters.videoId, rows.map((r) => r.id)));
  return rows.map((r) => ({ ...r, fighters: links.filter((l) => l.videoId === r.id).map(({ id, slug, fullName }) => ({ id, slug, fullName })) }));
}

export type VideoItem = Awaited<ReturnType<typeof listVideos>>['rows'][number];

export async function videoCategoryCounts() {
  const db = await getDb();
  const rows = await db.select({ category: s.videos.category, n: count() }).from(s.videos).groupBy(s.videos.category);
  return Object.fromEntries(rows.map((r) => [r.category, r.n])) as Record<string, number>;
}

export async function latestVideos(limit = 8, opts: { officialOnly?: boolean } = {}) {
  const db = await getDb();
  const rows = await db.query.videos.findMany({
    where: opts.officialOnly ? eq(s.videos.isOfficial, true) : undefined,
    with: { event: { columns: { name: true, slug: true } } },
    orderBy: desc(s.videos.publishedAt),
    limit,
  });
  return attachVideoFighters(rows);
}

export async function listNews(f: { category?: string; page?: number; pageSize?: number }) {
  const db = await getDb();
  const pageSize = f.pageSize ?? 20;
  const page = Math.max(1, f.page ?? 1);
  const where = f.category && (NEWS_CATEGORIES as readonly string[]).includes(f.category) ? eq(s.newsArticles.category, f.category) : undefined;
  const [{ total }] = await db.select({ total: count() }).from(s.newsArticles).where(where);
  const rows = await db
    .select({ a: s.newsArticles, sourceName: s.dataSources.name, sourceOfficial: s.dataSources.isOfficial })
    .from(s.newsArticles)
    .innerJoin(s.dataSources, eq(s.dataSources.id, s.newsArticles.sourceId))
    .where(where)
    .orderBy(desc(s.newsArticles.publishedAt))
    .limit(pageSize)
    .offset((page - 1) * pageSize);
  const ids = rows.map((r) => r.a.id);
  const fighters = ids.length
    ? await db
        .select({ articleId: s.newsFighters.articleId, id: s.fighters.id, slug: s.fighters.slug, fullName: s.fighters.fullName })
        .from(s.newsFighters)
        .innerJoin(s.fighters, eq(s.fighters.id, s.newsFighters.fighterId))
        .where(inArray(s.newsFighters.articleId, ids))
    : [];
  const events = ids.length
    ? await db
        .select({ articleId: s.newsEvents.articleId, id: s.events.id, slug: s.events.slug, name: s.events.name })
        .from(s.newsEvents)
        .innerJoin(s.events, eq(s.events.id, s.newsEvents.eventId))
        .where(inArray(s.newsEvents.articleId, ids))
    : [];
  return {
    rows: rows.map((r) => ({
      ...r.a,
      sourceName: r.sourceName,
      sourceOfficial: r.sourceOfficial,
      fighters: fighters.filter((x) => x.articleId === r.a.id).slice(0, 4),
      events: events.filter((x) => x.articleId === r.a.id).slice(0, 2),
    })),
    total,
    page,
    pageSize,
  };
}

export type NewsItem = Awaited<ReturnType<typeof listNews>>['rows'][number];

export async function newsCategoryCounts() {
  const db = await getDb();
  const rows = await db.select({ category: s.newsArticles.category, n: count() }).from(s.newsArticles).groupBy(s.newsArticles.category);
  return Object.fromEntries(rows.map((r) => [r.category, r.n])) as Record<string, number>;
}

export async function sourceNames() {
  const db = await getDb();
  const rows = await db.select({ id: s.dataSources.id, name: s.dataSources.name }).from(s.dataSources);
  return Object.fromEntries(rows.map((r) => [r.id, r.name])) as Record<string, string>;
}

export async function getVideo(id: number) {
  const db = await getDb();
  const v = await db.query.videos.findFirst({ where: eq(s.videos.id, id), with: { event: { columns: { name: true, slug: true } } } });
  return v ? (await attachVideoFighters([v]))[0] : null;
}
