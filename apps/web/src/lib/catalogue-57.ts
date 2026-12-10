import data from '../data/catalogue-57.json';

/**
 * The 57-model research catalogue, as its own data file.
 *
 * It is a second, separate dataset: the site's own catalogue
 * (`data/cars-pass.json`, 109 eligible records with prices) is untouched. This one
 * carries what the research pass documented — make, model, market, the source
 * document each record came from and where in that document the facts sit — with
 * no price, no rating and no figure the source did not print.
 *
 * Nothing here is derived or filled in. A field the record lacks stays absent, and
 * a note the researcher left is shown as a note, not as a spec.
 */
export type Cat57Spec = { label: string; value: string };
export type Cat57Variant = { name: string; specs: Cat57Spec[] };
export type Cat57Vehicle = {
  id: string;
  make: string;
  model: string;
  kind: string;
  year: number | null;
  market: string;
  image: string;
  source: string;
  sourceType: string;
  location: string;
  checked: string;
  note: string | null;
  variants: Cat57Variant[];
};

const rows = data as unknown as Cat57Vehicle[];

/** Brand, then model, in Latin order so the Arabic and English pages agree. */
export const CAT57: Cat57Vehicle[] = [...rows].sort(
  (a, b) => a.make.localeCompare(b.make, 'en') || a.model.localeCompare(b.model, 'en'),
);

export const CAT57_STATS = {
  models: CAT57.length,
  trims: CAT57.reduce((n, v) => n + v.variants.length, 0),
  facts: CAT57.reduce((n, v) => n + v.variants.reduce((k, s) => k + s.specs.length, 0), 0),
  brands: new Set(CAT57.map((v) => v.make)).size,
  markets: new Set(CAT57.map((v) => v.market)).size,
};

/** The picture the research pass drew for this record, served from /public. */
export function cat57Photo(key: string): string {
  return `/catalogue-57/${key}.webp`;
}

/* The 17 spec labels the records use, in English. The label is the only thing
   translated: a value is the source document's own wording and stays as recorded. */
const SPEC_EN: Record<string, string> = {
  المحرك: 'Engine',
  القوة: 'Power',
  العزم: 'Torque',
  'ناقل الحركة': 'Transmission',
  'الطول × العرض × الارتفاع': 'Length × width × height',
  'خزان الوقود': 'Fuel tank',
  الإطارات: 'Tyres',
  التجهيزات: 'Equipment',
  'قاعدة العجلات': 'Wheelbase',
  الدفع: 'Drivetrain',
  المقاعد: 'Seats',
  'الاستهلاك المنشور': 'Published consumption',
  'مساحة الأمتعة': 'Boot space',
  'الخلوص الأرضي': 'Ground clearance',
  الأداء: 'Performance',
  'الوزن بدون حمولة': 'Kerb weight',
  البطارية: 'Battery',
};

const KIND_EN: Record<string, string> = {
  SUV: 'SUV',
  سيدان: 'Sedan',
  'سيدان فاست باك': 'Fastback sedan',
  كوبيه: 'Coupé',
  'متعددة الاستخدامات': 'MPV',
};

const MARKET_EN: Record<string, string> = {
  مصر: 'Egypt',
  السعودية: 'Saudi Arabia',
  عُمان: 'Oman',
  الإمارات: 'UAE',
};

export function cat57SpecLabel(label: string, locale: string): string {
  return locale === 'ar' ? label : (SPEC_EN[label] ?? label);
}

export function cat57Kind(kind: string, locale: string): string {
  return locale === 'ar' ? kind : (KIND_EN[kind] ?? kind);
}

export function cat57Market(market: string, locale: string): string {
  return locale === 'ar' ? market : (MARKET_EN[market] ?? market);
}
