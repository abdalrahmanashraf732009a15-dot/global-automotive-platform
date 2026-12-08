/* How a dataset value is presented in the interface.
 *
 * The dataset stores what the manufacturer's page printed, in English, and it
 * mixes two kinds of value:
 *
 *  - a closed vocabulary: fuel type, drivetrain, body style, electrification and
 *    currency come from a short list, and the same idea is written the same way
 *    across models. These are labels, so the interface shows them in its own
 *    language.
 *  - free text: the transmission is written 33 different ways across 35 files
 *    ("6AT", "6-Speed Automatic", "Automatic, 9 gears"), and the engine
 *    description is a sentence. These are not labels and there is nothing to
 *    translate them to; they are shown exactly as recorded, marked as data.
 *
 * Anything a closed vocabulary does not cover falls through to the raw value,
 * marked as data, so a new spelling in the dataset degrades to the recorded text
 * rather than to a wrong translation.
 */

/** Field values that are labels, in the interface language. Latin tokens are
 *  wrapped in isolates so they sit correctly inside an Arabic sentence. */
const LABELS: Record<string, Record<string, Record<string, string>>> = {
  ar: {
    fuel_type: {
      Petrol: 'بنزين',
      Gasoline: 'بنزين',
      Diesel: 'ديزل',
      'Gasoline / 95 octane / DIN EN 228': 'بنزين 95 أوكتان (⁦DIN EN 228⁩)',
      'Petrol / Electric': 'بنزين / كهرباء',
      Super: 'بنزين سوبر',
      Premium: 'بنزين بريميوم',
    },
    drivetrain: {
      'Four Wheel Drive (4x4)': 'دفع رباعي (4×4)',
      'Full Time 4WD with Transfer Case (HI/LOW)': 'دفع رباعي مستمر مع علبة نقل (عالي/منخفض)',
      'All-Wheel Drive': 'دفع كلي',
      'All-wheel drive': 'دفع كلي',
      'Power Train: Four Wheel Drive (4x4)': 'دفع رباعي (4×4)',
      '4WD': 'دفع رباعي',
      AWD: 'دفع كلي',
      'Front-Wheel Drive (FWD)': 'دفع أمامي',
      'Front Wheel Drive': 'دفع أمامي',
      FWD: 'دفع أمامي',
      'Drivetrain: Super Select 4WD': 'دفع رباعي سوبر سيليكت',
      'Drivetrain: Super Select 4WD-II': 'دفع رباعي سوبر سيليكت ⁦II⁩',
      'Easy Select 4WD': 'دفع رباعي إيزي سيليكت',
      'quattro all-wheel drive': 'دفع كلي كواترو',
      '2WD': 'دفع ثنائي',
      RWD: 'دفع خلفي',
    },
    body_style: {
      SUV: 'سيارة رياضية متعددة الاستخدامات',
      'Luxury Large High SUV': 'رياضية متعددة الاستخدامات فاخرة كبيرة',
      'Luxury Medium SUV': 'رياضية متعددة الاستخدامات فاخرة متوسطة',
      'Luxury Medium Sedan': 'سيدان فاخرة متوسطة',
      Crossover: 'كروس أوفر',
      Saloon: 'سيدان',
    },
    electrification: {
      'Mild Hybrid': 'هجين خفيف',
      hybrid: 'هجين',
      none: 'بدون كهربة',
    },
    price_currency: {
      SAR: 'ريال سعودي',
      EGP: 'جنيه مصري',
    },
  },
};

/** Fields whose values are free text, so they are shown as recorded. */
const FREE_TEXT = new Set(['transmission', 'engine_description', 'transmission_code', 'engine']);

export type SpecValue = {
  /** What to show. */
  text: string;
  /** True when the text is the dataset's own English, shown as data rather than
   *  as a label: it keeps its own direction and the Latin face. */
  data: boolean;
};

export function specValue(locale: string, field: string, value: string): SpecValue {
  const table = LABELS[locale]?.[field];
  if (table && table[value]) return { text: table[value], data: false };
  if (FREE_TEXT.has(field)) return { text: value, data: true };
  /* A value outside the closed vocabulary: show it as recorded. */
  return { text: value, data: true };
}
