import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  findMainEvent,
  mapMethod,
  mapStatus,
  parseAthlete,
  parseAthleteStats,
  parseEspnNews,
  parseFightcenter,
  parseScoreboard,
} from '@/lib/providers/espn/parse';
import { parseWikipediaRankings } from '@/lib/providers/wikipedia/rankings';
import { parseIsoDuration, toVideo } from '@/lib/providers/youtube';
import { parseNewsFeed } from '@/lib/providers/rss-news';

const fx = (f: string) => fs.readFileSync(path.join(__dirname, '..', 'fixtures', f), 'utf8');
const json = (f: string) => JSON.parse(fx(f));

describe('ESPN status & method mapping', () => {
  it('maps statuses', () => {
    expect(mapStatus({ name: 'STATUS_SCHEDULED', state: 'pre' })).toBe('scheduled');
    expect(mapStatus({ name: 'STATUS_IN_PROGRESS', state: 'in' })).toBe('live');
    expect(mapStatus({ name: 'STATUS_FINAL', state: 'post' })).toBe('completed');
    expect(mapStatus({ name: 'STATUS_CANCELED', state: 'post' })).toBe('cancelled');
    expect(mapStatus({ name: 'STATUS_POSTPONED', state: 'pre' })).toBe('postponed');
  });
  it('maps result methods', () => {
    expect(mapMethod('kotko', 'KO/TKO')).toBe('ko_tko');
    expect(mapMethod('tko---doctors-stoppage', "TKO - Doctor's Stoppage")).toBe('ko_tko');
    expect(mapMethod('submission', 'Submission')).toBe('submission');
    expect(mapMethod('decision---unanimous', 'Decision - Unanimous')).toBe('decision_unanimous');
    expect(mapMethod(null, 'Decision - Split')).toBe('decision_split');
    expect(mapMethod(null, 'Decision - Majority')).toBe('decision_majority');
    expect(mapMethod('no-contest', 'No Contest')).toBe('no_contest');
    expect(mapMethod(null, 'Draw - Majority')).toBe('draw');
    expect(mapMethod(null, 'Disqualification')).toBe('dq');
    expect(mapMethod(' Kotko', null)).toBe('ko_tko');
  });
});

describe('ESPN fightcenter parser', () => {
  const { event, videos, report } = parseFightcenter(json('espn-fightcenter.json'));
  it('parses event and full card', () => {
    expect(event.name).toBe('UFC 335: Oliveira vs. Lopes');
    expect(event.detailLevel).toBe('full');
    expect(event.status).toBe('completed');
    expect(event.venue?.name).toBe('T-Mobile Arena');
    expect(event.fights.length).toBe(13);
    expect(report.skipped).toBe(0);
  });
  it('assigns card segments and bout order', () => {
    const main = event.fights[0];
    expect(main.boutOrder).toBe(1);
    expect(main.isMainEvent).toBe(true);
    expect(main.cardSegment).toBe('main');
    expect(event.fights.filter((f) => f.cardSegment === 'prelims').length).toBe(4);
    expect(event.fights.filter((f) => f.cardSegment === 'early_prelims').length).toBe(4);
  });
  it('parses results, methods and stats', () => {
    const main = event.fights[0];
    expect(main.result?.outcome).toBe('win');
    expect(main.result?.method).toBe('ko_tko');
    expect(main.result?.methodDetail).toBe('Punch');
    expect(main.result?.round).toBe(1);
    expect(main.result?.time).toBe('0:58');
    const winnerName = [main.fighterA, main.fighterB].find((f) => f.externalId === main.result?.winnerExternalId)?.fullName;
    expect(winnerName).toBe('Diego Lopes');
    const lopes = main.fighterA.fullName === 'Diego Lopes' ? main.stats?.a : main.stats?.b;
    expect(lopes?.sigStrikesLanded).toBe(7);
    expect(lopes?.sigStrikesAttempted).toBe(10);
    const nc = event.fights.find((f) => f.result?.outcome === 'no_contest');
    expect(nc).toBeTruthy();
    const split = event.fights.find((f) => f.result?.method === 'decision_split');
    expect(split?.result?.scorecards?.scores.length).toBe(3);
  });
  it('maps fighter physicals', () => {
    const lopes = event.fights[0].fighterA.fullName === 'Diego Lopes' ? event.fights[0].fighterA : event.fights[0].fighterB;
    expect(lopes.heightIn).toBe(71);
    expect(lopes.reachIn).toBe(72.5);
    expect(lopes.countryCode).toBe('BR');
    expect(lopes.divisionId).toBe('lightweight');
  });
  it('parses ESPN clips without embedding', () => {
    expect(videos.length).toBeGreaterThan(0);
    expect(videos[0].embedUrl).toBeNull();
  });
});

describe('ESPN scoreboard parser', () => {
  const { events, calendar } = parseScoreboard(json('espn-scoreboard.json'));
  it('parses events with basic detail', () => {
    expect(events.length).toBe(2);
    expect(calendar.length).toBe(3);
    const ufc335 = events.find((e) => e.externalId === '600061401')!;
    expect(ufc335.detailLevel).toBe('basic');
    expect(ufc335.fights.length).toBe(13);
    const main = ufc335.fights.find((f) => f.isMainEvent)!;
    expect([main.fighterA.fullName, main.fighterB.fullName].sort()).toEqual(['Charles Oliveira', 'Diego Lopes']);
    expect(main.result?.method).toBe('ko_tko');
    expect(main.result?.isOfficial).toBe(false);
  });
  it('finds main events from event titles', () => {
    const e = events[0];
    expect(findMainEvent(e.name, e.fights)).toBeTruthy();
  });
});

describe('ESPN athlete parser', () => {
  it('parses profile, record and history', () => {
    const { profile } = parseAthlete(json('espn-athlete.json'));
    expect(profile.fullName).toBe('Conor McGregor');
    expect(profile.nickname).toBe('The Notorious');
    expect(profile.birthDate).toBe('1988-07-14');
    expect(profile.countryCode).toBe('IE');
    expect(profile.record?.wins).toBe(22);
    expect(profile.record?.koTkoWins).toBe(19);
    expect(profile.record?.submissionWins).toBe(1);
    expect(profile.history.length).toBe(6);
    expect(profile.history[0].date.getTime()).toBeGreaterThan(profile.history[1].date.getTime());
    expect(profile.history.find((h) => h.eventName.startsWith('UFC 264'))?.method).toBe('ko_tko');
  });
  it('parses career stats and leaves unavailable ones null', () => {
    const s = parseAthleteStats(json('espn-athlete-stats.json'))!;
    expect(s.sigStrikesLandedPerMin).toBeCloseTo(5.27);
    expect(s.takedownAccuracy).toBeCloseTo(55.56);
    expect(s.sigStrikeDefense).toBeNull();
    expect(s.takedownDefense).toBeNull();
  });
});

describe('news & video parsers', () => {
  it('parses ESPN news', () => {
    const a = parseEspnNews(json('espn-news.json'));
    expect(a.length).toBeGreaterThan(0);
    expect(a[0].url).toMatch(/^https:\/\/www\.espn\.com/);
  });
  it('parses MMA Fighting atom feed', () => {
    const a = parseNewsFeed(fx('mmafighting-feed.xml'), 'mmafighting');
    expect(a.length).toBe(3);
    expect(a[0].headline.length).toBeGreaterThan(10);
    expect(a[0].url).toMatch(/^https:\/\/www\.mmafighting\.com\//);
  });
  it('maps YouTube Data API uploads and respects the embeddable flag', () => {
    const item = { id: 'abc123', title: 'UFC 323 Highlights', description: 'd', publishedAt: '2026-12-07T08:00:00Z', channelTitle: 'UFC' };
    const v = toVideo(item, { duration: 600, embeddable: true });
    expect(v.embedUrl).toBe('https://www.youtube-nocookie.com/embed/abc123');
    expect(v.url).toBe('https://www.youtube.com/watch?v=abc123');
    expect(v.isOfficial).toBe(true);
    expect(v.durationSeconds).toBe(600);
    expect(toVideo(item, { duration: null, embeddable: false }).embedUrl).toBeNull();
    expect(parseIsoDuration('PT1H2M3S')).toBe(3723);
  });
});

describe('Wikipedia rankings parser', () => {
  const snap = parseWikipediaRankings(fx('wikipedia-rankings-article.html'));
  it('reads the release date', () => {
    expect(snap.releasedOn).toBe('2026-12-08');
  });
  it('covers P4P and every division with champions', () => {
    const keys = new Set(snap.entries.map((e) => e.divisionKey));
    for (const k of ['mens-p4p', 'womens-p4p', 'lightweight', 'heavyweight', 'flyweight', 'womens-strawweight', 'womens-bantamweight']) {
      expect(keys.has(k), k).toBe(true);
    }
    const lw = snap.entries.filter((e) => e.divisionKey === 'lightweight');
    expect(lw.find((e) => e.isChampion)?.fighterName).toBe('Justin Gaethje');
    expect(lw.find((e) => e.rank === 1)?.fighterName).toBe('Ilia Topuria');
    expect(lw.find((e) => e.rank === 1)?.movement).toBe('steady');
    const p4p = snap.entries.filter((e) => e.divisionKey === 'mens-p4p');
    expect(p4p.length).toBeGreaterThanOrEqual(15);
  });

  it('keeps tied ranks ("1 (T)") instead of dropping them', () => {
    const snap = parseWikipediaRankings(fx('wikipedia-rankings-article.html'));
    const fw = snap.entries.filter((e) => e.divisionKey === 'featherweight' && !e.isChampion);
    expect(fw.length).toBeGreaterThanOrEqual(15);
    expect(fw.filter((e) => e.rank === 1).length).toBe(2);
    expect(fw.some((e) => e.fighterName === 'Diego Lopes')).toBe(true);
  });
});
