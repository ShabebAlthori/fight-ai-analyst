/**
 * Rankings provider: parses the "media rankings" tables of Wikipedia's "UFC rankings" article
 * (CC BY-SA 4.0), which mirrors the official UFC rankings voted by media members.
 * The official ufc.com/rankings page blocks automated access and offers no public API.
 */
import * as cheerio from 'cheerio';
import { fetchText } from '../http';
import type { RankingEntry, RankingsSnapshot } from '../types';
import { divisionFromLabel } from '../../divisions';

// The article page, not /api/rest_v1/: Wikipedia's robots.txt disallows /api/ for automated
// clients and welcomes "friendly, low-speed bots" on article pages. Fetched at most every 12 hours.
export const WIKIPEDIA_RANKINGS_URL = 'https://en.wikipedia.org/wiki/UFC_rankings';

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

function parseReleaseDate(text: string): string | null {
  const m = text.match(/released on (\w+) (\d{1,2}), (\d{4})/i);
  if (!m) return null;
  const mi = MONTHS.indexOf(m[1].toLowerCase());
  if (mi < 0) return null;
  return `${m[3]}-${String(mi + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}`;
}

function sectionKey(title: string, gender: 'male' | 'female'): string | null {
  const t = title.toLowerCase();
  if (t.includes('pound')) return gender === 'female' ? 'womens-p4p' : 'mens-p4p';
  return divisionFromLabel(gender === 'female' && !t.includes('women') ? `Women's ${title}` : title);
}

export function parseWikipediaRankings(html: string): RankingsSnapshot {
  const $ = cheerio.load(html);
  const entries: RankingEntry[] = [];
  let releasedOn: string | null = null;
  let releaseNote: string | null = null;

  const groups = $('h2')
    .toArray()
    .filter((h) => /media rankings/i.test($(h).text()));

  for (const h2 of groups) {
    const gender: 'male' | 'female' = /women/i.test($(h2).text()) ? 'female' : 'male';
    // Parsoid HTML (served for article views) wraps each heading in a <section>; walk the h3 sub-sections of this h2's section.
    const section = $(h2).closest('section');
    const scope = section.length ? section : $(h2).parent();
    scope.find('h3').each((_, h3) => {
      const title = $(h3).text().trim();
      const key = sectionKey(title, gender);
      if (!key) return;
      const sub = $(h3).closest('section').length ? $(h3).closest('section') : $(h3).parent();
      const text = sub.text().replace(/\s+/g, ' ');
      const date = parseReleaseDate(text);
      if (date && (!releasedOn || date > releasedOn)) {
        releasedOn = date;
        releaseNote = text.match(/Rankings released on [^.]+\./i)?.[0]?.trim() ?? null;
      }
      const table = sub.find('table').first();
      if (!table.length) return;
      entries.push(...parseTable($, table, key, title));
    });
  }
  return { releasedOn, releaseNote, entries };
}

function parseTable($: cheerio.CheerioAPI, table: cheerio.Cheerio<never> | cheerio.Cheerio<any>, key: string, label: string): RankingEntry[] {
  const rows = table.find('tr').toArray();
  if (rows.length < 2) return [];
  // Header row: map column names to body-cell indexes (header cells may span columns).
  const header = $(rows[0]).children('th,td').toArray();
  const cols: Record<string, number> = {};
  let idx = 0;
  for (const th of header) {
    const name = $(th).text().replace(/\s+/g, ' ').trim().toLowerCase();
    const titleAttr = $(th).find('[title]').attr('title')?.toLowerCase() ?? '';
    const k = titleAttr.includes('previous rank') ? 'movement' : name;
    if (!(k in cols)) cols[k] = idx;
    idx += Number($(th).attr('colspan') || 1);
  }
  const rankCol = cols['rank'] ?? 0;
  const fighterCol = cols['fighter'] ?? 2;
  const recordCol = cols['record'];
  const moveCol = cols['movement'] ?? cols['m'];
  const isoCol = cols['iso'];

  const out: RankingEntry[] = [];
  for (const tr of rows.slice(1)) {
    const cells = $(tr).children('th,td').toArray();
    if (cells.length <= fighterCol) continue;
    const rankText = $(cells[rankCol]).text().trim();
    const fighterCell = $(cells[fighterCol]);
    const fighterName = (fighterCell.find('a').first().text() || fighterCell.text()).replace(/\s+/g, ' ').trim();
    if (!fighterName || /^(result|event|opponent)$/i.test(fighterName)) continue;
    let rank: number;
    let isChampion = false;
    let isInterim = false;
    if (/^IC$/i.test(rankText)) {
      rank = 0;
      isChampion = true;
      isInterim = true;
    } else if (/^C$/i.test(rankText)) {
      rank = 0;
      isChampion = true;
    } else if (/^\d+\s*(?:\(T\))?$/i.test(rankText)) {
      // "3 (T)" marks a tie: both fighters share the position.
      rank = Number(rankText.match(/\d+/)![0]);
    } else continue;

    let movement: RankingEntry['movement'] = null;
    let movementBy: number | null = null;
    if (moveCol !== undefined && cells[moveCol]) {
      const mc = $(cells[moveCol]);
      const sig = `${mc.find('[title]').attr('title') ?? ''} ${mc.find('img').attr('alt') ?? ''}`.toLowerCase();
      const n = mc.text().match(/\d+/);
      if (sig.includes('increase')) movement = 'up';
      else if (sig.includes('decrease')) movement = 'down';
      else if (sig.includes('steady')) movement = 'steady';
      else if (/new/.test(sig) || /\bnew\b|NR/i.test(mc.text())) movement = 'new';
      movementBy = movement === 'up' || movement === 'down' ? (n ? Number(n[0]) : null) : null;
    }
    out.push({
      divisionKey: key,
      divisionLabel: label,
      rank,
      isChampion,
      isInterimChampion: isInterim,
      fighterName,
      record: recordCol !== undefined && cells[recordCol] ? $(cells[recordCol]).text().replace(/\s+/g, ' ').trim() || null : null,
      movement,
      movementBy,
      countryName: isoCol !== undefined && cells[isoCol] ? $(cells[isoCol]).find('a').attr('title') ?? null : null,
    });
  }
  return out;
}

export const wikipediaRankingsProvider = {
  async fetch() {
    const html = await fetchText(WIKIPEDIA_RANKINGS_URL, { accept: 'text/html' });
    return parseWikipediaRankings(html);
  },
};
