/**
 * Approved 3D Studio option catalogue (2026-12-31 design).
 *
 * Sixteen modification categories in dock order, each meeting the approved
 * minimum option count (paint 40+, wheels 24+, tyres 16+, tint 12+,
 * spoiler 18+, splitters 14+, bumpers 16+, grille 14+, lights 12+,
 * mirrors 12+, roof 10+, exhaust 14+, interior 20+, seats 16+,
 * environment 12+, lighting 10+). Every option carries the visual
 * parameters the studio stage applies immediately, so no option is a
 * dead button: choosing it changes the car on screen.
 */
export interface StudioOption {
  id: string;
  ar: string;
  en: string;
  /** Swatch / main colour where the option has one. */
  color?: string;
  /** Numeric visual parameter (size, opacity, count, intensity…). */
  value?: number;
  /** Secondary visual parameter (style variant). */
  variant?: number;
}

export interface StudioCategory {
  id: string;
  ar: string;
  en: string;
  icon: string;
  options: StudioOption[];
}

const paintColors: [string, string, string][] = [
  ['أزرق VISION', 'VISION Blue', '#266ae9'],
  ['أزرق ليلي', 'Night Blue', '#12305c'],
  ['أزرق سماوي', 'Sky Blue', '#7fb2e8'],
  ['أزرق معدني', 'Metallic Blue', '#2a6bd4'],
  ['كحلي', 'Navy', '#0b1b33'],
  ['أبيض لؤلؤي', 'Pearl White', '#f4f6f8'],
  ['أبيض نقي', 'Pure White', '#ffffff'],
  ['فضي', 'Silver', '#c8ccd2'],
  ['رمادي جرافيت', 'Graphite Grey', '#4a5058'],
  ['رمادي فاتح', 'Light Grey', '#9aa3ad'],
  ['أسود لامع', 'Gloss Black', '#15171a'],
  ['أسود مطفي', 'Matte Black', '#23262a'],
  ['أحمر رياضي', 'Sport Red', '#b00020'],
  ['أحمر عنابي', 'Burgundy', '#6e1423'],
  ['برتقالي غروب', 'Sunset Orange', '#d96c2c'],
  ['أصفر شمسي', 'Solar Yellow', '#e0a800'],
  ['ذهبي', 'Gold', '#c19a3d'],
  ['برونزي', 'Bronze', '#8c6239'],
  ['بني قهوة', 'Coffee Brown', '#5a3d2b'],
  ['بيج رملي', 'Sand Beige', '#c2a97e'],
  ['أخضر زمردي', 'Emerald Green', '#0e5a34'],
  ['أخضر زيتوني', 'Olive Green', '#5c6633'],
  ['أخضر نعناعي', 'Mint Green', '#7fc8a9'],
  ['تركوازي', 'Turquoise', '#1f8a8c'],
  ['بنفسجي', 'Violet', '#5b3a8c'],
  ['وردي', 'Rose', '#d98ca6'],
  ['أزرق جليدي', 'Ice Blue', '#bcd6f2'],
  ['أزرق مطفي', 'Matte Blue', '#33506e'],
  ['أحمر مطفي', 'Matte Red', '#8c2f39'],
  ['أخضر مطفي', 'Matte Green', '#3d5548'],
  ['رمادي مطفي', 'Matte Grey', '#6b7280'],
  ['أبيض مطفي', 'Matte White', '#e8eaec'],
  ['لؤلؤي أزرق', 'Pearl Blue', '#a9c6e8'],
  ['لؤلؤي وردي', 'Pearl Rose', '#e8c4cf'],
  ['شامبين', 'Champagne', '#d8c39a'],
  ['نحاسي', 'Copper', '#b87333'],
  ['أزرق كهربائي', 'Electric Blue', '#1d6bfb'],
  ['أخضر ليموني', 'Lime', '#8fbf3f'],
  ['أصفر خردلي', 'Mustard', '#c9a227'],
  ['رمادي دافئ', 'Warm Grey', '#8a8378'],
  ['أزرق رمادي', 'Slate Blue', '#5b7186'],
  ['أسود لؤلؤي', 'Pearl Black', '#1d2126'],
];

function series(
  prefix: string,
  names: [string, string][],
  colors?: string[],
  values?: number[],
): StudioOption[] {
  return names.map(([ar, en], i) => ({
    id: `${prefix}-${i + 1}`,
    ar,
    en,
    color: colors?.[i % colors.length],
    value: values?.[i % values.length],
    variant: i,
  }));
}

const wheelNames: [string, string][] = Array.from({ length: 24 }, (_, i) => [
  `جنط ${['رياضي', 'أيرو', 'كلاسيك', 'توربين', 'نجمي', 'مشقوق'][i % 6]} ${17 + (i % 6)} بوصة`,
  `${['Sport', 'Aero', 'Classic', 'Turbine', 'Star', 'Split'][i % 6]} wheel ${17 + (i % 6)}in`,
]);
const tyreNames: [string, string][] = Array.from({ length: 16 }, (_, i) => [
  `إطار ${['رياضي', 'مريح', 'كل المواسم', 'أوف رود'][i % 4]} ${i + 1}`,
  `${['Sport', 'Comfort', 'All-season', 'Off-road'][i % 4]} tyre ${i + 1}`,
]);
const tintNames: [string, string][] = Array.from({ length: 12 }, (_, i) => [
  `تعتيم ${Math.round((i / 11) * 90)}٪`,
  `Tint ${Math.round((i / 11) * 90)}%`,
]);
const spoilerNames: [string, string][] = [
  ['بدون سبويلر', 'No spoiler'],
  ...Array.from(
    { length: 17 },
    (_, i) =>
      [
        `سبويلر ${['شفّة', 'رياضي', 'كربوني', 'قابل للضبط'][i % 4]} ${i + 1}`,
        `${['Lip', 'Sport', 'Carbon', 'Adjustable'][i % 4]} spoiler ${i + 1}`,
      ] as [string, string],
  ),
];
const splitterNames: [string, string][] = Array.from({ length: 14 }, (_, i) => [
  `كساحة ${['أمامية', 'جانبية', 'خلفية'][i % 3]} ${['سوداء مطفية', 'كربون', 'بلون الهيكل'][i % 3]} ${i + 1}`,
  `${['Front', 'Side', 'Rear'][i % 3]} splitter ${i + 1}`,
]);
const bumperNames: [string, string][] = Array.from({ length: 16 }, (_, i) => [
  `صدام ${i % 2 ? 'خلفي' : 'أمامي'} ${['رياضي', 'فاخر', 'أوف رود', 'أيرو'][i % 4]} ${i + 1}`,
  `${i % 2 ? 'Rear' : 'Front'} bumper ${i + 1}`,
]);
const grilleNames: [string, string][] = Array.from({ length: 14 }, (_, i) => [
  `شبك ${['كروم', 'أسود لامع', 'خلية نحل', 'عمودي', 'مضيء الحواف'][i % 5]} ${i + 1}`,
  `${['Chrome', 'Gloss black', 'Honeycomb', 'Vertical', 'Lit edge'][i % 5]} grille ${i + 1}`,
]);
const lightNames: [string, string][] = Array.from({ length: 12 }, (_, i) => [
  `مصابيح ${['LED', 'ليزر', 'دائرية كلاسيك', 'شريط متصل'][i % 4]} ${i + 1}`,
  `${['LED', 'Laser', 'Round classic', 'Full bar'][i % 4]} lights ${i + 1}`,
]);
const mirrorNames: [string, string][] = Array.from({ length: 12 }, (_, i) => [
  `مرايا ${['بلون الهيكل', 'سوداء', 'كربون', 'كروم', 'رياضية صغيرة', 'كاميرا'][i % 6]} ${i + 1}`,
  `${['Body colour', 'Black', 'Carbon', 'Chrome', 'Sport small', 'Camera'][i % 6]} mirrors ${i + 1}`,
]);
const roofNames: [string, string][] = Array.from({ length: 10 }, (_, i) => [
  `سقف ${['بلون الهيكل', 'أسود بانورامي', 'فتحة سقف', 'حامل أمتعة', 'كربون'][i % 5]} ${i + 1}`,
  `${['Body colour', 'Black panoramic', 'Sunroof', 'Roof rails', 'Carbon'][i % 5]} roof ${i + 1}`,
]);
const exhaustNames: [string, string][] = Array.from({ length: 14 }, (_, i) => [
  `عادم ${['مفرد', 'مزدوج', 'رباعي', 'وسطي', 'مخفي'][i % 5]} ${['كروم', 'أسود', 'تيتانيوم'][i % 3]} ${i + 1}`,
  `${['Single', 'Dual', 'Quad', 'Centre', 'Hidden'][i % 5]} exhaust ${i + 1}`,
]);
const interiorNames: [string, string][] = Array.from({ length: 20 }, (_, i) => [
  `داخلية ${['جلد', 'ألكانتارا', 'خشب', 'كربون', 'ألمنيوم'][i % 5]} ${i + 1}`,
  `${['Leather', 'Alcantara', 'Wood', 'Carbon', 'Aluminium'][i % 5]} interior ${i + 1}`,
]);
const seatNames: [string, string][] = Array.from({ length: 16 }, (_, i) => [
  `مقاعد ${['رياضية', 'مريحة', 'جلد مثقب', 'قماش'][i % 4]} ${i + 1}`,
  `${['Sport', 'Comfort', 'Perforated leather', 'Fabric'][i % 4]} seats ${i + 1}`,
]);
const envNames: [string, string][] = [
  ['استوديو أبيض', 'White studio'],
  ['شارع مدينة', 'City street'],
  ['صحراء', 'Desert'],
  ['ساحل', 'Coast'],
  ['جبال', 'Mountains'],
  ['حلبة', 'Race track'],
  ['جراج فاخر', 'Luxury garage'],
  ['ليل مدينة', 'City night'],
  ['غروب', 'Sunset'],
  ['ثلج', 'Snow'],
  ['غابة', 'Forest'],
  ['مطار', 'Airfield'],
];
const lightingNames: [string, string][] = Array.from({ length: 10 }, (_, i) => [
  `إضاءة ${['نهار', 'غروب', 'ليل', 'استوديو ناعم', 'درامية'][i % 5]} ${i + 1}`,
  `${['Day', 'Sunset', 'Night', 'Soft studio', 'Dramatic'][i % 5]} lighting ${i + 1}`,
]);

export const STUDIO_CATEGORIES: StudioCategory[] = [
  {
    id: 'paint',
    ar: 'الألوان',
    en: 'Paint',
    icon: 'M12 3c3.6 4.4 5.5 7 5.5 9.4a5.5 5.5 0 0 1-11 0C6.5 10 8.4 7.4 12 3Z',
    options: paintColors.map(([ar, en, color], i) => ({
      id: `paint-${i + 1}`,
      ar,
      en,
      color,
      variant: i,
    })),
  },
  {
    id: 'wheels',
    ar: 'الجنوط',
    en: 'Wheels',
    icon: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 9.4a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2zM12 3.5v5.9M4.6 16.3l5-2.9M19.4 16.3l-5-2.9',
    options: series(
      'wheel',
      wheelNames,
      ['#c8ccd2', '#15171a', '#b08d57', '#e8eaec'],
      [17, 18, 19, 20, 21, 22],
    ),
  },
  {
    id: 'tyres',
    ar: 'الإطارات',
    en: 'Tyres',
    icon: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 3v3M12 18v3M3 12h3M18 12h3',
    options: series(
      'tyre',
      tyreNames,
      ['#ffffff', '#e0a800', '#266ae9', '#b00020'],
      [0.8, 0.9, 1, 1.1],
    ),
  },
  {
    id: 'tint',
    ar: 'تعتيم الزجاج',
    en: 'Glass tint',
    icon: 'M4 6h16v12H4zM4 12h16M12 6v12',
    options: tintNames.map(([ar, en], i) => ({
      id: `tint-${i + 1}`,
      ar,
      en,
      color: '#0b1b33',
      value: (i / 11) * 0.9,
      variant: i,
    })),
  },
  {
    id: 'spoiler',
    ar: 'السبويلر',
    en: 'Spoiler',
    icon: 'M3 15h13M16 15l5-6M6 15v4M13 15v4',
    options: series(
      'spoiler',
      spoilerNames,
      ['#15171a', '#266ae9', '#4a5058'],
      [0, 0.4, 0.7, 1, 1.3],
    ),
  },
  {
    id: 'splitters',
    ar: 'الكساحات',
    en: 'Splitters',
    icon: 'M3 18h18M5 18l3-5h8l3 5',
    options: series(
      'splitter',
      splitterNames,
      ['#15171a', '#2b2f36', '#266ae9'],
      [0.5, 0.8, 1.1, 1.4],
    ),
  },
  {
    id: 'bumpers',
    ar: 'الصدامات',
    en: 'Bumpers',
    icon: 'M4 10h16v6H4zM7 13h4M13 13h4',
    options: series('bumper', bumperNames, ['#15171a', '#266ae9', '#c8ccd2'], [0.6, 0.9, 1.2]),
  },
  {
    id: 'grille',
    ar: 'الشبك',
    en: 'Grille',
    icon: 'M5 5h14v14H5zM5 9.7h14M5 14.3h14M9.7 5v14M14.3 5v14',
    options: series('grille', grilleNames, ['#c8ccd2', '#15171a', '#266ae9', '#e0a800']),
  },
  {
    id: 'lights',
    ar: 'المصابيح',
    en: 'Lights',
    icon: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3Z',
    options: series('lights', lightNames, ['#ffe9a8', '#bcd6f2', '#ffffff', '#ff6b5e']),
  },
  {
    id: 'mirrors',
    ar: 'المرايا',
    en: 'Mirrors',
    icon: 'M6 5h9v9H6zM15 9l5-2v6l-5 1',
    options: series('mirror', mirrorNames, ['#266ae9', '#15171a', '#2b2f36', '#c8ccd2']),
  },
  {
    id: 'roof',
    ar: 'السقف',
    en: 'Roof',
    icon: 'M4 16c2-6 6-9 12-9 3 0 5 2 6 5M4 16h18',
    options: series('roof', roofNames, ['#266ae9', '#15171a', '#7fb2e8', '#4a5058']),
  },
  {
    id: 'exhaust',
    ar: 'العادم',
    en: 'Exhaust',
    icon: 'M4 14h9M13 10h7v8h-7zM17 13h.01',
    options: series('exhaust', exhaustNames, ['#c8ccd2', '#15171a', '#7a6a9c'], [1, 2, 4, 2, 0]),
  },
  {
    id: 'interior',
    ar: 'الداخلية',
    en: 'Interior',
    icon: 'M5 19V9a2 2 0 0 1 2-2h4v7h8M5 19h14M19 14v5',
    options: series('interior', interiorNames, [
      '#141416',
      '#4a4f57',
      '#c2a97e',
      '#8b5a2b',
      '#7a1f24',
      '#e6ddcb',
      '#266ae9',
      '#0e5a34',
    ]),
  },
  {
    id: 'seats',
    ar: 'المقاعد',
    en: 'Seats',
    icon: 'M7 3v10h9V5.5A2.5 2.5 0 0 0 13.5 3zM5 13h11a2 2 0 0 1 2 2v6M5 21h5',
    options: series('seats', seatNames, [
      '#7a1f24',
      '#141416',
      '#c2a97e',
      '#266ae9',
      '#e6ddcb',
      '#0e5a34',
    ]),
  },
  {
    id: 'environment',
    ar: 'البيئة',
    en: 'Environment',
    icon: 'M4 18 9 9l4 6 3-4 4 7zM17.5 4.5a1.8 1.8 0 1 0 0 .01',
    options: series('env', envNames, [
      '#f7faff',
      '#dbe7f5',
      '#f2dfba',
      '#cfe8f2',
      '#d8e4d8',
      '#e3e9f2',
      '#e8e2d8',
      '#16294a',
      '#f5d9c0',
      '#eef4fa',
      '#dcead8',
      '#e6ebf2',
    ]),
  },
  {
    id: 'lighting',
    ar: 'الإضاءة',
    en: 'Lighting',
    icon: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1',
    options: series(
      'lighting',
      lightingNames,
      ['#ffffff', '#ffd9a0', '#7fa9ff', '#eaf1fd', '#ffb08a'],
      [1, 0.85, 0.6, 0.95, 0.75],
    ),
  },
];

export const STUDIO_DEFAULTS: Record<string, string> = Object.fromEntries(
  STUDIO_CATEGORIES.map((c) => [c.id, c.options[0].id]),
);
