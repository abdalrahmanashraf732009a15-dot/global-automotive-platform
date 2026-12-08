/**
 * The reviewed Arabic list, shared by the message test and the rendered-page test.
 *
 * It is a reviewed list, not a vocabulary oracle. The owner named the first two forms
 * himself on 2026-12-08; the rest come from his order's example list and from this
 * audit. Adding a form here means somebody read the sentence it was caught in and
 * decided it was dialect, not that a word looked suspicious.
 */
export const DIALECT = [
  { form: 'عربيتك', standard: 'سيارتك', source: "the owner's own example, 2026-12-08" },
  {
    form: 'لها زي ما سيبتها',
    standard: 'كما تركتها',
    source: "the owner's own example, 2026-12-08",
  },
  { form: 'عربيات', standard: 'سيارات', source: "the order's example list" },
  { form: 'عربية', standard: 'سيارة', source: "the order's example list" },
  { form: 'مفيهوش', standard: 'لا يحتوي على / لا توجد به', source: "the order's example list" },
  { form: 'اختار', standard: 'اختر', source: "the order's example list" },
  { form: 'دور على', standard: 'ابحث عن', source: "the order's example list" },
  { form: 'الجراج', standard: 'المرآب', source: "the order's example list" },
  { form: 'جراج', standard: 'مرآب', source: "the order's example list" },
  {
    form: 'اللي',
    standard: 'الذي / التي',
    source: 'Egyptian relative pronoun, added by this audit',
  },
  { form: 'بتاع', standard: 'الخاص بـ', source: 'Egyptian possessive, added by this audit' },
  { form: 'كده', standard: 'هكذا', source: 'Egyptian, added by this audit' },
  { form: 'مش', standard: 'ليس / ليست', source: 'Egyptian negation, added by this audit' },
  { form: 'عايز', standard: 'أريد / تريد', source: 'Egyptian, added by this audit' },
];

export const GLOSSARY = [
  { term: 'سيارة', meaning: 'car (singular)' },
  { term: 'سيارات', meaning: 'cars' },
  { term: 'المرآب', meaning: 'the garage band and its nav entry' },
  { term: 'الكتالوج', meaning: 'the catalogue band and its nav entry' },
  { term: 'الاستوديو', meaning: 'the studio band and its nav entry' },
  { term: 'الماركة', meaning: 'make, in the filters' },
  { term: 'الموديل', meaning: 'model, in the filters' },
];

/** Whole-word match that understands Arabic script (\b is ASCII-only in JavaScript). */
export function mentions(text, form) {
  const escaped = form.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^\\p{L}])${escaped}([^\\p{L}]|$)`, 'u').test(text);
}
