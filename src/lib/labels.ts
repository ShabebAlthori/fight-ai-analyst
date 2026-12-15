import { getDivision } from './divisions';

export function divisionName(id: string | null | undefined, locale: string, fallback?: string | null) {
  const d = getDivision(id ?? null);
  if (d) return locale === 'ar' ? d.nameAr : d.nameEn;
  if (id === 'mens-p4p') return locale === 'ar' ? 'الأفضل بغض النظر عن الوزن — رجال' : "Men's pound-for-pound";
  if (id === 'womens-p4p') return locale === 'ar' ? 'الأفضل بغض النظر عن الوزن — سيدات' : "Women's pound-for-pound";
  if (fallback && /catch/i.test(fallback)) return locale === 'ar' ? 'وزن متفق عليه' : 'Catchweight';
  return fallback ?? '';
}

export function stanceName(stance: string | null | undefined, locale: string) {
  if (!stance) return null;
  if (locale !== 'ar') return stance;
  const map: Record<string, string> = { orthodox: 'تقليدية (أورثودوكس)', southpaw: 'يسارية (ساوث باو)', switch: 'متبدّلة (سويتش)', 'open stance': 'مفتوحة' };
  return map[stance.toLowerCase()] ?? stance;
}

export function styleName(style: string | null | undefined, locale: string) {
  if (!style) return null;
  if (locale !== 'ar') return style;
  const map: Record<string, string> = {
    striker: 'ضارب',
    grappler: 'مصارع',
    wrestler: 'مصارع حرّ',
    'brazilian jiu-jitsu': 'جوجيتسو برازيلي',
    boxer: 'ملاكم',
    kickboxer: 'كيك بوكسر',
    'muay thai': 'مواي تاي',
    'all-rounder': 'متكامل',
    karate: 'كاراتيه',
    sambo: 'سامبو',
    judo: 'جودو',
    taekwondo: 'تايكوندو',
  };
  return map[style.toLowerCase()] ?? style;
}
