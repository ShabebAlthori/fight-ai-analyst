/**
 * Rule-based classification of video titles and news headlines.
 * Rules are transparent keyword matches; the UI states that labels are automatic.
 */

export const VIDEO_CATEGORIES = [
  'event_highlights',
  'knockouts',
  'submissions',
  'fight_of_the_night',
  'performance_of_the_night',
  'championship',
  'interviews',
  'press_conferences',
  'weigh_ins',
  'face_offs',
  'classic_fights',
  'other',
] as const;
export type VideoCategory = (typeof VIDEO_CATEGORIES)[number];

const VIDEO_RULES: [VideoCategory, RegExp][] = [
  ['weigh_ins', /weigh[- ]?ins?\b/i],
  ['face_offs', /face[- ]?offs?\b|staredown/i],
  ['press_conferences', /press conference|presser|media day|media scrum/i],
  ['fight_of_the_night', /fight of the night|\bfotn\b/i],
  ['performance_of_the_night', /performance of the night|\bpotn\b/i],
  ['classic_fights', /free fight|full fight|fight marathon|classic|flashback|on this day|throwback/i],
  ['submissions', /submission|choke|armbar|kimura|guillotine|triangle|\btaps?\b/i],
  ['knockouts', /knock ?outs?|\bt?kos?\b|knocked out|finishes|brutal|slept/i],
  ['interviews', /interview|sits? down|in studio|reacts?|post[- ]fight|octagon interview|exclusive/i],
  ['championship', /title|champion|belt/i],
  ['event_highlights', /highlights?|recap|#ufc\w*|\bufc \d+\b|fight night|noche ufc/i],
];

export function classifyVideo(title: string, description?: string | null): VideoCategory {
  for (const [cat, re] of VIDEO_RULES) if (re.test(title)) return cat;
  const d = description?.slice(0, 300) ?? '';
  for (const [cat, re] of VIDEO_RULES) if (cat !== 'event_highlights' && re.test(d)) return cat;
  return 'other';
}

export const NEWS_CATEGORIES = [
  'announcement',
  'injury',
  'withdrawal',
  'replacement',
  'championship',
  'rankings',
  'press_conference',
  'official_statement',
  'results',
  'general',
] as const;
export type NewsCategory = (typeof NEWS_CATEGORIES)[number];

const NEWS_RULES: [NewsCategory, RegExp][] = [
  ['replacement', /replac|steps in|short[- ]notice|new opponent|fills in/i],
  ['withdrawal', /withdraw|pulls? out|pulled from|out of (ufc|the|his|her)|scrapped|cancel+ed|off the card|forced out/i],
  ['injury', /injur|surgery|hospital|torn|broken|fracture|concussion|medical/i],
  ['rankings', /rankings?|ranked|pound[- ]for[- ]pound|\bp4p\b/i],
  ['press_conference', /press conference|presser|media day/i],
  ['official_statement', /statement|suspen|usada|commission|ruling|fined|anti-doping|appeal/i],
  ['announcement', /announc|booked|set for|added to|to headline|headlines?|targeted for|official for|matchup|vs\.? .+ (at|for) ufc|card/i],
  ['championship', /title|champion|belt/i],
  ['results', /results|defeats|beats|knocks? out|submits|stops|wins|edges|scorecard/i],
];

export function classifyNews(headline: string, summary?: string | null): NewsCategory {
  for (const [cat, re] of NEWS_RULES) if (re.test(headline)) return cat;
  const s = summary ?? '';
  for (const [cat, re] of NEWS_RULES) if (re.test(s)) return cat;
  return 'general';
}

export type Confirmation = 'official' | 'confirmed' | 'report' | 'coverage';

/** Distinguishes official/confirmed information from media reports. */
export function classifyConfirmation(headline: string, summary: string | null | undefined, sourceIsOfficial: boolean): Confirmation {
  if (sourceIsOfficial) return 'official';
  const t = `${headline} ${summary ?? ''}`;
  if (/reportedly|according to (sources|people)|sources? (say|said|tell)|\breport(s|ed)?:|in the works|in talks|expected to|targeting|rumou?r|could be next|plans? to/i.test(t)) {
    return 'report';
  }
  if (/officially|announced|announces|confirmed|confirms|made official/i.test(t)) return 'confirmed';
  return 'coverage';
}
