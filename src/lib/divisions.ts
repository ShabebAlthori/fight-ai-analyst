/** Weight divisions and helpers. Shared by server and client code (no secrets). */

export type DivisionId =
  | 'flyweight'
  | 'bantamweight'
  | 'featherweight'
  | 'lightweight'
  | 'welterweight'
  | 'middleweight'
  | 'light-heavyweight'
  | 'heavyweight'
  | 'womens-strawweight'
  | 'womens-flyweight'
  | 'womens-bantamweight'
  | 'womens-featherweight';

export type RankingKey = DivisionId | 'mens-p4p' | 'womens-p4p';

export interface DivisionDef {
  id: DivisionId;
  nameEn: string;
  nameAr: string;
  limitLbs: number;
  gender: 'male' | 'female';
  sortOrder: number;
}

export const DIVISIONS: DivisionDef[] = [
  { id: 'heavyweight', nameEn: 'Heavyweight', nameAr: 'الوزن الثقيل', limitLbs: 265, gender: 'male', sortOrder: 1 },
  { id: 'light-heavyweight', nameEn: 'Light Heavyweight', nameAr: 'الوزن الثقيل الخفيف', limitLbs: 205, gender: 'male', sortOrder: 2 },
  { id: 'middleweight', nameEn: 'Middleweight', nameAr: 'الوزن المتوسط', limitLbs: 185, gender: 'male', sortOrder: 3 },
  { id: 'welterweight', nameEn: 'Welterweight', nameAr: 'وزن الويلتر', limitLbs: 170, gender: 'male', sortOrder: 4 },
  { id: 'lightweight', nameEn: 'Lightweight', nameAr: 'الوزن الخفيف', limitLbs: 155, gender: 'male', sortOrder: 5 },
  { id: 'featherweight', nameEn: 'Featherweight', nameAr: 'وزن الريشة', limitLbs: 145, gender: 'male', sortOrder: 6 },
  { id: 'bantamweight', nameEn: 'Bantamweight', nameAr: 'وزن الديك', limitLbs: 135, gender: 'male', sortOrder: 7 },
  { id: 'flyweight', nameEn: 'Flyweight', nameAr: 'وزن الذبابة', limitLbs: 125, gender: 'male', sortOrder: 8 },
  { id: 'womens-featherweight', nameEn: "Women's Featherweight", nameAr: 'وزن الريشة للسيدات', limitLbs: 145, gender: 'female', sortOrder: 9 },
  { id: 'womens-bantamweight', nameEn: "Women's Bantamweight", nameAr: 'وزن الديك للسيدات', limitLbs: 135, gender: 'female', sortOrder: 10 },
  { id: 'womens-flyweight', nameEn: "Women's Flyweight", nameAr: 'وزن الذبابة للسيدات', limitLbs: 125, gender: 'female', sortOrder: 11 },
  { id: 'womens-strawweight', nameEn: "Women's Strawweight", nameAr: 'وزن القشة للسيدات', limitLbs: 115, gender: 'female', sortOrder: 12 },
];

export const RANKING_KEYS: RankingKey[] = [
  'mens-p4p',
  'womens-p4p',
  ...DIVISIONS.map((d) => d.id),
];

const BY_ID = new Map(DIVISIONS.map((d) => [d.id, d]));

export function getDivision(id: string | null | undefined): DivisionDef | undefined {
  return id ? BY_ID.get(id as DivisionId) : undefined;
}

export function isDivisionId(id: string): id is DivisionId {
  return BY_ID.has(id as DivisionId);
}

/**
 * Maps free-text weight-class labels from providers ("W Strawweight", "Women's Bantamweight",
 * "Light Heavyweight", "Catch Weight") to a division id. Returns null for catchweights/unknown.
 */
export function divisionFromLabel(label: string | null | undefined, gender?: string | null): DivisionId | null {
  if (!label) return null;
  const l = label.toLowerCase().replace(/[’']/g, '').replace(/\s+/g, ' ').trim();
  if (l.includes('catch')) return null;
  const female = /\bwomens?\b|^w |\bw\./.test(l) || gender?.toLowerCase() === 'female';
  const base = l.replace(/\bwomens?\b/, '').replace(/^w /, '').replace(/division|rankings?|champions?|\(.*\)/g, '').trim();
  const order: [string, string][] = [
    ['light heavyweight', 'light-heavyweight'],
    ['light-heavyweight', 'light-heavyweight'],
    ['heavyweight', 'heavyweight'],
    ['middleweight', 'middleweight'],
    ['welterweight', 'welterweight'],
    ['lightweight', 'lightweight'],
    ['featherweight', 'featherweight'],
    ['bantamweight', 'bantamweight'],
    ['flyweight', 'flyweight'],
    ['strawweight', 'strawweight'],
  ];
  for (const [needle, id] of order) {
    if (base.includes(needle)) {
      if (id === 'strawweight') return 'womens-strawweight';
      if (female) {
        const w = `womens-${id}` as DivisionId;
        return BY_ID.has(w) ? w : null;
      }
      return id as DivisionId;
    }
  }
  return null;
}
