/** Generic RSS / Atom news feed parser for reputable MMA outlets. */
import { XMLParser } from 'fast-xml-parser';
import { fetchText } from './http';
import type { NormalizedNewsArticle } from './types';
import { stripHtml, truncate } from '../text';

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_' });

function asArray<T>(v: T | T[] | undefined): T[] {
  return v === undefined ? [] : Array.isArray(v) ? v : [v];
}

function text(v: unknown): string {
  if (v == null) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'object' && v && '#text' in v) return String((v as Record<string, unknown>)['#text']);
  return String(v);
}

export function parseNewsFeed(xml: string, sourceId: string, filter?: RegExp): NormalizedNewsArticle[] {
  const doc = parser.parse(xml);
  const out: NormalizedNewsArticle[] = [];
  if (doc.feed) {
    for (const e of asArray<any>(doc.feed.entry)) {
      const link = asArray<any>(e.link).find((l) => !l['@_rel'] || l['@_rel'] === 'alternate')?.['@_href'];
      const title = stripHtml(text(e.title));
      if (!link || !title) continue;
      const cats = asArray<any>(e.category).map((c) => c['@_term'] ?? '').join(' ');
      if (filter && !filter.test(`${title} ${cats} ${link}`)) continue;
      out.push({
        sourceId,
        externalId: text(e.id) || null,
        url: link,
        headline: title,
        summary: truncate(stripHtml(text(e.summary) || text(e.content)), 320) || null,
        imageUrl: null,
        author: e.author?.name ? text(e.author.name) : null,
        publishedAt: new Date(text(e.published) || text(e.updated)),
      });
    }
  } else if (doc.rss?.channel) {
    for (const it of asArray<any>(doc.rss.channel.item)) {
      const link = text(it.link);
      const title = stripHtml(text(it.title));
      if (!link || !title) continue;
      if (filter && !filter.test(`${title} ${link}`)) continue;
      out.push({
        sourceId,
        externalId: text(it.guid) || null,
        url: link,
        headline: title,
        summary: truncate(stripHtml(text(it.description)), 320) || null,
        imageUrl: it.enclosure?.['@_url'] ?? null,
        author: it['dc:creator'] ? text(it['dc:creator']) : null,
        publishedAt: new Date(text(it.pubDate)),
      });
    }
  }
  return out.filter((a) => !Number.isNaN(a.publishedAt.getTime()));
}

export const NEWS_FEEDS = [
  // MMA Fighting (Vox Media) — filtered to UFC coverage.
  { sourceId: 'mmafighting', url: 'https://www.mmafighting.com/rss/current.xml', filter: /ufc|dana white|octagon/i },
];

export const rssNewsProvider = {
  async fetch(feed: (typeof NEWS_FEEDS)[number]) {
    const xml = await fetchText(feed.url, { accept: 'application/rss+xml,application/atom+xml,application/xml' });
    return parseNewsFeed(xml, feed.sourceId, feed.filter);
  },
};
