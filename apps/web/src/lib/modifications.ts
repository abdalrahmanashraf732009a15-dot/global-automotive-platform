/* The parts the modifications page can change, and the options recorded for each.
 *
 * The list of parts is the approved design's own five tabs. The options are the
 * design's own examples where it gives them: the six wheel styles and the seven
 * paint colours in the mockups. Nothing is added beyond that, because a parts
 * catalogue is a list of real products and this repository holds none yet. A part
 * with no recorded options says so rather than showing an invented set.
 *
 * A wheel style has no licensed photograph in the repository. Its tile shows the
 * finish colour and a line about the shape of the wheel itself, so the six options
 * can be told apart without pretending a picture exists.
 */
export type PartId = 'wheels' | 'paint' | 'calipers' | 'tint' | 'spoiler';

export interface PartOption {
  id: string;
  /** The option's name in both locales, as the design writes it. */
  name: { ar: string; en: string };
  /** The finish or variant line under the name. */
  finish: { ar: string; en: string };
  /** A CSS colour or gradient, for a part whose option is a colour: the paint
   *  itself, or a wheel's finish. */
  swatch?: string;
  /** A short description of the option's own shape, so two options without a
   *  photograph can still be told apart. */
  detail?: { ar: string; en: string };
}

export interface Part {
  id: PartId;
  name: { ar: string; en: string };
  options: PartOption[];
}

const PAINT_SWATCH = (from: string, to: string): string =>
  `radial-gradient(circle at 35% 30%, rgba(255,255,255,.6) 0, transparent 25%), linear-gradient(135deg, ${from}, ${to})`;

export const PARTS: Part[] = [
  {
    id: 'wheels',
    name: { ar: 'العجلات', en: 'Wheels' },
    options: [
      {
        id: 'double-five',
        name: { ar: '5 أذرع مزدوجة', en: '5 double spokes' },
        finish: { ar: 'أسود لامع', en: 'Gloss black' },
        swatch: '#15161a',
        detail: { ar: 'أذرع مزدوجة رقيقة، مركز مسطّح', en: 'Slim double spokes, flat centre' },
      },
      {
        id: 'cross-mesh',
        name: { ar: 'شبك متقاطع', en: 'Cross mesh' },
        finish: { ar: 'كروم', en: 'Chrome' },
        swatch: '#c9ced6',
        detail: { ar: 'شبكة متقاطعة عريضة، مركز عميق', en: 'Wide crossed mesh, deep centre' },
      },
      {
        id: 'deep-six',
        name: { ar: '6 أذرع عميقة', en: '6 deep spokes' },
        finish: { ar: 'برونزي', en: 'Bronze' },
        swatch: '#8a6a3e',
        detail: { ar: 'ستة أذرع عريضة، مركز مقعّر', en: 'Six wide spokes, dished centre' },
      },
      {
        id: 'turbine',
        name: { ar: 'توربين', en: 'Turbine' },
        finish: { ar: 'رمادي مطفي', en: 'Matte grey' },
        swatch: '#6b6f76',
        detail: { ar: 'أذرع ملتوية على شكل توربين', en: 'Twisted turbine blades' },
      },
      {
        id: 'forged-five',
        name: { ar: '5 أذرع مطروقة', en: '5 forged spokes' },
        finish: { ar: 'أبيض', en: 'White' },
        swatch: '#e9eaec',
        detail: {
          ar: 'خمسة أذرع مطروقة بسماكة متفاوتة',
          en: 'Five forged spokes of varying thickness',
        },
      },
      {
        id: 'concave',
        name: { ar: 'مقعّرة', en: 'Concave' },
        finish: { ar: 'رمادي غامق', en: 'Dark grey' },
        swatch: '#3a3d42',
        detail: { ar: 'مركز مقعّر بعمق', en: 'Deep concave face' },
      },
    ],
  },
  {
    id: 'paint',
    name: { ar: 'الطلاء', en: 'Paint' },
    options: [
      {
        id: 'red',
        name: { ar: 'أحمر', en: 'Red' },
        finish: { ar: 'طلاء', en: 'Paint' },
        swatch: PAINT_SWATCH('#c8101a', '#000c'),
      },
      {
        id: 'blue',
        name: { ar: 'أزرق', en: 'Blue' },
        finish: { ar: 'طلاء', en: 'Paint' },
        swatch: PAINT_SWATCH('#1d3f9e', '#000c'),
      },
      {
        id: 'yellow',
        name: { ar: 'أصفر', en: 'Yellow' },
        finish: { ar: 'طلاء', en: 'Paint' },
        swatch: PAINT_SWATCH('#e0b400', '#000c'),
      },
      {
        id: 'green',
        name: { ar: 'أخضر', en: 'Green' },
        finish: { ar: 'طلاء', en: 'Paint' },
        swatch: PAINT_SWATCH('#1f7a3a', '#000c'),
      },
      {
        id: 'silver',
        name: { ar: 'فضي', en: 'Silver' },
        finish: { ar: 'طلاء', en: 'Paint' },
        swatch: PAINT_SWATCH('#b9bcc2', '#000c'),
      },
      {
        id: 'matte',
        name: { ar: 'مطفي', en: 'Matte' },
        finish: { ar: 'طلاء', en: 'Paint' },
        swatch: PAINT_SWATCH('#2a2a2d', '#000c'),
      },
      {
        id: 'white',
        name: { ar: 'أبيض', en: 'White' },
        finish: { ar: 'طلاء', en: 'Paint' },
        swatch: PAINT_SWATCH('#eeeeee', '#000c'),
      },
    ],
  },
  /* The three parts below have no recorded options yet: the design shows the tab,
     and the repository holds no parts list for them. */
  { id: 'calipers', name: { ar: 'الكاليبرز', en: 'Calipers' }, options: [] },
  { id: 'tint', name: { ar: 'التظليل', en: 'Tint' }, options: [] },
  { id: 'spoiler', name: { ar: 'السبويلر', en: 'Spoiler' }, options: [] },
];
