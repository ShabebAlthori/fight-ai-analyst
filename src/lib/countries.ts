/**
 * Country helpers. Providers use IOC/FIFA-style 3-letter codes (ESPN flag URLs) or English names.
 * We resolve them to ISO-3166 alpha-2 so the UI can localize names with Intl.DisplayNames.
 */

const CODE_TO_ISO2: Record<string, string> = {
  afg: 'AF', alb: 'AL', alg: 'DZ', and: 'AD', ang: 'AO', arg: 'AR', arm: 'AM', aru: 'AW', aus: 'AU', aut: 'AT',
  aze: 'AZ', bah: 'BS', bhr: 'BH', brn: 'BH', ban: 'BD', bar: 'BB', blr: 'BY', bel: 'BE', bih: 'BA', bol: 'BO',
  bra: 'BR', bul: 'BG', cam: 'KH', can: 'CA', chi: 'CL', chn: 'CN', cmr: 'CM', col: 'CO', crc: 'CR', cro: 'HR',
  cub: 'CU', cyp: 'CY', cze: 'CZ', den: 'DK', dom: 'DO', drc: 'CD', cod: 'CD', ecu: 'EC', egy: 'EG', esa: 'SV',
  esp: 'ES', est: 'EE', eth: 'ET', fin: 'FI', fra: 'FR', gab: 'GA', geo: 'GE', ger: 'DE', gha: 'GH', gre: 'GR',
  gua: 'GT', guy: 'GY', hai: 'HT', hon: 'HN', hkg: 'HK', hun: 'HU', ina: 'ID', ind: 'IN', iri: 'IR', irn: 'IR',
  irl: 'IE', irq: 'IQ', isl: 'IS', isr: 'IL', ita: 'IT', jam: 'JM', jor: 'JO', jpn: 'JP', kaz: 'KZ', ken: 'KE',
  kgz: 'KG', kor: 'KR', sko: 'KR', ksa: 'SA', kuw: 'KW', lat: 'LV', lib: 'LB', lbn: 'LB', ltu: 'LT', lux: 'LU',
  mar: 'MA', mas: 'MY', mda: 'MD', mex: 'MX', mgl: 'MN', mne: 'ME', mtg: 'ME', mkd: 'MK', mya: 'MM', ned: 'NL',
  ngr: 'NG', nga: 'NG', nzl: 'NZ', nor: 'NO', pak: 'PK', pan: 'PA', par: 'PY', per: 'PE', phi: 'PH', ple: 'PS',
  pol: 'PL', por: 'PT', pur: 'PR', qat: 'QA', rom: 'RO', rou: 'RO', rsa: 'ZA', rus: 'RU', sen: 'SN', ser: 'RS',
  srb: 'RS', sin: 'SG', svk: 'SK', slo: 'SI', svn: 'SI', sui: 'CH', sur: 'SR', swe: 'SE', syr: 'SY', tha: 'TH',
  tjk: 'TJ', tpe: 'TW', tri: 'TT', tun: 'TN', tur: 'TR', uae: 'AE', uga: 'UG', ukr: 'UA', uru: 'UY', usa: 'US',
  uzb: 'UZ', ven: 'VE', vie: 'VN', yem: 'YE', zim: 'ZW', zam: 'ZM', irq2: 'IQ', tkm: 'TM', lby: 'LY', sud: 'SD',
  oma: 'OM', con: 'CG', cmb: 'KH', mlt: 'MT', mon: 'MC', bhu: 'BT', nep: 'NP', sri: 'LK', fij: 'FJ', sam: 'WS',
  ton: 'TO', png: 'PG', gbr: 'GB',
};

/** Home nations of the UK have no ISO-3166-1 code; localize them explicitly. */
const SPECIAL_NAMES: Record<string, { en: string; ar: string }> = {
  eng: { en: 'England', ar: 'إنجلترا' },
  sct: { en: 'Scotland', ar: 'اسكتلندا' },
  wal: { en: 'Wales', ar: 'ويلز' },
  nir: { en: 'Northern Ireland', ar: 'أيرلندا الشمالية' },
};

const NAME_TO_ISO2: Record<string, string> = {
  usa: 'US', 'united states': 'US', 'united states of america': 'US', russia: 'RU', brazil: 'BR', 'south korea': 'KR',
  'korea, south': 'KR', türkiye: 'TR', turkey: 'TR', czechia: 'CZ', 'czech republic': 'CZ', 'united kingdom': 'GB',
  'democratic republic of congo': 'CD', 'dr congo': 'CD', 'united arab emirates': 'AE', 'saudi arabia': 'SA',
  'new zealand': 'NZ', 'south africa': 'ZA', 'dominican republic': 'DO', 'el salvador': 'SV', 'puerto rico': 'PR',
  netherlands: 'NL', georgia: 'GE', ireland: 'IE', palestine: 'PS',
};

export function flagCodeFromUrl(url: string | null | undefined): string | null {
  const m = url?.match(/\/countries\/500\/([a-z0-9]+)\.png/i);
  return m ? m[1].toLowerCase() : null;
}

/** Returns an ISO alpha-2 code, a special home-nation key prefixed with "x-", or null. */
export function resolveCountryCode(code: string | null | undefined, name?: string | null): string | null {
  const c = code?.toLowerCase();
  if (c && SPECIAL_NAMES[c]) return `x-${c}`;
  if (c && CODE_TO_ISO2[c]) return CODE_TO_ISO2[c];
  const n = name?.toLowerCase().trim();
  if (n) {
    const special = Object.entries(SPECIAL_NAMES).find(([, v]) => v.en.toLowerCase() === n);
    if (special) return `x-${special[0]}`;
    if (NAME_TO_ISO2[n]) return NAME_TO_ISO2[n];
  }
  return null;
}

const displayNamesCache = new Map<string, Intl.DisplayNames>();

/** Localized country name; falls back to the provider's English name. */
export function countryName(code: string | null | undefined, fallback: string | null | undefined, locale: string) {
  if (code?.startsWith('x-')) {
    const s = SPECIAL_NAMES[code.slice(2)];
    if (s) return locale === 'ar' ? s.ar : s.en;
  }
  if (code && /^[A-Z]{2}$/.test(code)) {
    try {
      let dn = displayNamesCache.get(locale);
      if (!dn) {
        dn = new Intl.DisplayNames([locale], { type: 'region' });
        displayNamesCache.set(locale, dn);
      }
      const v = dn.of(code);
      if (v && v !== code) return v;
    } catch {
      /* fall through */
    }
  }
  return fallback ?? null;
}
