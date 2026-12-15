/** ESPN provider: network access only; parsing lives in ./parse.ts. */
import { fetchJson } from '../http';
import { parseAthlete, parseAthleteStats, parseEspnNews, parseFightcenter, parseScoreboard } from './parse';

const SITE = 'https://site.api.espn.com/apis/site/v2/sports/mma/ufc';
const WEB = 'https://site.web.api.espn.com/apis/common/v3/sports/mma';
const CORE = 'https://sports.core.api.espn.com/v2/sports/mma';

export const espnProvider = {
  /** All UFC events of a calendar year (season listing; basic detail). */
  async season(year: number) {
    return parseScoreboard(await fetchJson(`${SITE}/scoreboard?dates=${year}`));
  },
  /** Full card for one event: segments, bout order, methods, scorecards, per-fight stats, clips. */
  async eventCard(externalId: string) {
    return parseFightcenter(await fetchJson(`${WEB}/ufc/fightcenter/${encodeURIComponent(externalId)}`));
  },
  async athlete(externalId: string) {
    return parseAthlete(await fetchJson(`${WEB}/athletes/${encodeURIComponent(externalId)}`));
  },
  async athleteStats(externalId: string) {
    return parseAthleteStats(await fetchJson(`${CORE}/athletes/${encodeURIComponent(externalId)}/statistics`));
  },
  async news(limit = 50) {
    return parseEspnNews(await fetchJson(`${SITE}/news?limit=${limit}`));
  },
};
