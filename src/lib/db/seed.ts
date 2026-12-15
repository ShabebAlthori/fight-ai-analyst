import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from './schema';
import { DIVISIONS } from '../divisions';

export const SOURCES: (typeof schema.dataSources.$inferInsert)[] = [
  {
    id: 'espn',
    name: 'ESPN MMA data',
    homepage: 'https://www.espn.com/mma/',
    kind: 'events,results,fighters,statistics',
    isOfficial: false,
    licenseNote:
      'Public, undocumented ESPN JSON endpoints (no key). Subject to ESPN Terms of Use; obtain a licensed feed for commercial use.',
  },
  {
    id: 'wikipedia',
    name: 'Wikipedia — UFC rankings',
    homepage: 'https://en.wikipedia.org/wiki/UFC_rankings',
    kind: 'rankings',
    isOfficial: false,
    licenseNote: 'CC BY-SA 4.0 (attribution shown on the rankings page). Read from the article page, which robots.txt permits; community-maintained mirror of the official UFC media rankings.',
  },
  {
    id: 'youtube',
    name: 'UFC on YouTube (official channel)',
    homepage: 'https://www.youtube.com/@ufc',
    kind: 'videos',
    isOfficial: true,
    licenseNote:
      'YouTube Data API v3 (needs YOUTUBE_API_KEY; the public RSS feed is disallowed by robots.txt). Videos play in the YouTube embedded player and are never re-hosted.',
  },
  {
    id: 'espn-news',
    name: 'ESPN MMA News',
    homepage: 'https://www.espn.com/mma/',
    kind: 'news',
    isOfficial: false,
    licenseNote: 'Headlines and short summaries link back to the original articles.',
  },
  {
    id: 'mmafighting',
    name: 'MMA Fighting',
    homepage: 'https://www.mmafighting.com',
    kind: 'news',
    isOfficial: false,
    licenseNote: 'Public RSS feed; headlines and summaries link back to the original articles.',
  },
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function seedReferenceData(db: NodePgDatabase<any>) {
  for (const d of DIVISIONS) {
    await db
      .insert(schema.weightDivisions)
      .values(d)
      .onConflictDoUpdate({
        target: schema.weightDivisions.id,
        set: { nameEn: d.nameEn, nameAr: d.nameAr, limitLbs: d.limitLbs, gender: d.gender, sortOrder: d.sortOrder },
      });
  }
  for (const s of SOURCES) {
    await db
      .insert(schema.dataSources)
      .values(s)
      .onConflictDoUpdate({
        target: schema.dataSources.id,
        set: { name: s.name, homepage: s.homepage, kind: s.kind, isOfficial: s.isOfficial, licenseNote: s.licenseNote },
      });
  }
  await db.execute(sql`select 1`);
}
