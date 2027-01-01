import { createHash } from 'node:crypto';

/**
 * The final parts-and-dealers system (owner approval 2026-12-31), as pure logic.
 *
 * Shape of the system, in one paragraph: a dealer classifies a part with a few
 * basic filters (part type, car brand/model, year-or-generation range, optional
 * engine/trim, mounting position when the type needs one, more than one car and
 * explicit exclusions) and writes the exact identity in separate fields (market
 * name, manufacturer, part model, manufacturer number, OEM number, alternates,
 * country/year of manufacture, other fitments, notes, description). Required:
 * name + manufacturer + model-or-number + at least one number, or an explicit
 * "no visible number" which goes through stricter review. Each part type adds
 * 3-6 guided fields with choose-or-write suggestions. Sale data (condition,
 * quantity, price, city/pickup, delivery, warranty, dealer contact) is separate
 * from the part definition; there is no in-site payment or commission in this
 * phase. Offers from different dealers that describe the same part share one
 * definition through the fingerprint below. Compatibility trust is explicit:
 * OEM-backed, reviewed, or a dealer claim — never silently upgraded. Offers are
 * reviewed before publishing (draft / in_review / published / sold / suspended /
 * expired), expire 30 days after publishing or the last availability
 * confirmation, and search ranks exact number > trust > completeness >
 * proximity > freshness > price.
 *
 * The 979 draft catalogue parts and the 9,521 transferred fitment claims stay
 * reference-only: nothing in this module publishes them, and transferred claims
 * are marked `is_reference_only` so they can seed suggestions but never pose as
 * a verified fitment.
 */

export interface GuidedField {
  key: string;
  labelAr: string;
  labelEn: string;
  /** Choose-or-write suggestions; the dealer may always type a different value. */
  suggestions: string[];
  /** True when the mounting position is one of the basic filters for this type. */
  mounting?: boolean;
}

export interface PartType {
  code: string;
  nameAr: string;
  nameEn: string;
  /** Market synonyms (Egyptian Arabic first), used by search expansion. */
  synonyms: string[];
  guidedFields: GuidedField[];
}

const f = (
  key: string,
  labelAr: string,
  labelEn: string,
  suggestions: string[] = [],
  mounting = false,
): GuidedField => ({ key, labelAr, labelEn, suggestions, ...(mounting ? { mounting } : {}) });

const position = (suggestions: string[]) =>
  f('mountingPosition', 'مكان التركيب', 'Mounting position', suggestions, true);
/* Two-axis types (shock absorbers, control arms) carry axle and side as
   separate directed fields. Sharing one key made the sell form overwrite
   «أمامي» with «يمين» (and vice versa), so a front-right part could not be
   entered at all. The fitment row still stores one composite position. */
const axle = () =>
  f(
    'mountingAxle',
    'مكان التركيب — أمامي/خلفي',
    'Mounting axle',
    ['أمامي', 'خلفي', 'أمامي وخلفي'],
    true,
  );
const side = () =>
  f(
    'mountingSide',
    'مكان التركيب — يمين/شمال',
    'Mounting side',
    ['يمين', 'شمال', 'يمين وشمال'],
    true,
  );

/** 24 part types — the basic filter list (spec: 17+). */
export const PART_TYPES: PartType[] = [
  {
    code: 'spark-plug',
    nameAr: 'بوجيهات',
    nameEn: 'Spark plugs',
    synonyms: ['بوجيه', 'بوجيهات', 'شمعة احتراق', 'شمعات احتراق', 'spark plug', 'spark plugs'],
    guidedFields: [
      f('threadSize', 'مقاس السن', 'Thread size', ['M10', 'M12', 'M14']),
      f('electrodeMaterial', 'مادة القطب', 'Electrode material', ['نيكل', 'بلاتين', 'إيريديوم']),
      f('gap', 'الخلوص (مم)', 'Gap (mm)', ['0.8', '0.9', '1.0', '1.1']),
      f('quantityPerPack', 'عدد القطع في العلبة', 'Pieces per pack', ['1', '4', '6']),
    ],
  },
  {
    code: 'brake-pad',
    nameAr: 'تيل فرامل',
    nameEn: 'Brake pads',
    synonyms: ['تيل فرامل', 'تيل', 'فحمات فرامل', 'لقم فرامل', 'brake pad', 'brake pads'],
    guidedFields: [
      axle(),
      f('material', 'الخامة', 'Material', ['سيراميك', 'شبه معدني', 'عضوي']),
      f('wearSensor', 'حساس تآكل', 'Wear sensor', ['مع حساس', 'بدون حساس']),
      f('quantityPerSet', 'عدد القطع في الطقم', 'Pieces per set', ['4']),
    ],
  },
  {
    code: 'brake-disc',
    nameAr: 'طنابير / أقراص فرامل',
    nameEn: 'Brake discs',
    synonyms: ['طنبورة', 'طنابير', 'قرص فرامل', 'ديسك فرامل', 'brake disc', 'rotor'],
    guidedFields: [
      axle(),
      f('diameterMm', 'القطر (مم)', 'Diameter (mm)'),
      f('vented', 'مهواة', 'Vented', ['مهواة', 'مصمتة']),
      f('boltCount', 'عدد المسامير', 'Bolt count', ['4', '5', '6']),
    ],
  },
  {
    code: 'brake-shoe',
    nameAr: 'أحذية فرامل',
    nameEn: 'Brake shoes',
    synonyms: ['أحذية فرامل', 'لقم طنبورة', 'brake shoe', 'brake shoes'],
    guidedFields: [
      axle(),
      f('diameterMm', 'القطر (مم)', 'Diameter (mm)'),
      f('widthMm', 'العرض (مم)', 'Width (mm)'),
    ],
  },
  {
    code: 'oil-filter',
    nameAr: 'فلتر زيت',
    nameEn: 'Oil filter',
    synonyms: ['فلتر زيت', 'oil filter'],
    guidedFields: [
      f('filterKind', 'نوع الفلتر', 'Kind', ['علبة معدنية', 'حشوة ورقية']),
      f('threadSize', 'مقاس السن', 'Thread size', ['M20x1.5', '3/4-16']),
      f('antiDrainValve', 'صمام منع الرجوع', 'Anti-drain valve', ['يوجد', 'لا يوجد']),
    ],
  },
  {
    code: 'air-filter',
    nameAr: 'فلتر هواء',
    nameEn: 'Air filter',
    synonyms: ['فلتر هواء', 'فلتر هوا', 'air filter'],
    guidedFields: [
      f('shape', 'الشكل', 'Shape', ['مستطيل', 'دائري', 'مخروطي']),
      f('lengthMm', 'الطول (مم)', 'Length (mm)'),
      f('widthMm', 'العرض (مم)', 'Width (mm)'),
    ],
  },
  {
    code: 'cabin-filter',
    nameAr: 'فلتر تكييف',
    nameEn: 'Cabin filter',
    synonyms: ['فلتر تكييف', 'فلتر مكيف', 'فلتر كابينة', 'cabin filter'],
    guidedFields: [
      f('media', 'الوسط', 'Media', ['ورقي', 'فحم نشط']),
      f('lengthMm', 'الطول (مم)', 'Length (mm)'),
      f('widthMm', 'العرض (مم)', 'Width (mm)'),
    ],
  },
  {
    code: 'fuel-filter',
    nameAr: 'فلتر بنزين / وقود',
    nameEn: 'Fuel filter',
    synonyms: ['فلتر بنزين', 'فلتر وقود', 'fuel filter'],
    guidedFields: [
      position(['خارجي', 'داخل التانك']),
      f('fuelType', 'نوع الوقود', 'Fuel type', ['بنزين', 'ديزل']),
      f('connection', 'التوصيل', 'Connection', ['خرطوم', 'فيشة سريعة', 'سن']),
    ],
  },
  {
    code: 'shock-absorber',
    nameAr: 'مساعدين',
    nameEn: 'Shock absorbers',
    synonyms: ['مساعد', 'مساعدين', 'ممتص صدمات', 'shock absorber', 'strut'],
    guidedFields: [
      axle(),
      side(),
      f('kind', 'النوع', 'Kind', ['غاز', 'زيت', 'غاز وزيت']),
      f('withSpringSeat', 'قاعدة ياي', 'Spring seat', ['مع قاعدة', 'بدون قاعدة']),
    ],
  },
  {
    code: 'battery',
    nameAr: 'بطارية',
    nameEn: 'Battery',
    synonyms: ['بطارية', 'بطاريه', 'battery'],
    guidedFields: [
      f('capacityAh', 'السعة (أمبير/ساعة)', 'Capacity (Ah)', ['55', '60', '70', '80', '100']),
      f('cca', 'تيار التشغيل CCA', 'CCA'),
      f('terminalSide', 'جهة الأقطاب', 'Terminal side', ['يمين', 'شمال']),
      f('technology', 'التقنية', 'Technology', ['سائلة', 'AGM', 'EFB', 'جيل']),
    ],
  },
  {
    code: 'alternator',
    nameAr: 'دينامو',
    nameEn: 'Alternator',
    synonyms: ['دينامو', 'مولد', 'alternator'],
    guidedFields: [
      f('amps', 'الأمبير', 'Amps', ['70', '90', '110', '130']),
      f('pulley', 'الطنبورة', 'Pulley', ['عادية', 'كلاتش']),
      f('voltage', 'الفولت', 'Voltage', ['12V', '24V']),
    ],
  },
  {
    code: 'starter-motor',
    nameAr: 'مارش',
    nameEn: 'Starter motor',
    synonyms: ['مارش', 'بادئ حركة', 'starter'],
    guidedFields: [
      f('teeth', 'عدد الأسنان', 'Teeth'),
      f('powerKw', 'القدرة (كيلوواط)', 'Power (kW)'),
      f('voltage', 'الفولت', 'Voltage', ['12V', '24V']),
    ],
  },
  {
    code: 'water-pump',
    nameAr: 'طلمبة مياه',
    nameEn: 'Water pump',
    synonyms: ['طلمبة مياه', 'طلمبة مية', 'مضخة مياه', 'water pump'],
    guidedFields: [
      f('drive', 'التشغيل', 'Drive', ['سير كاتينة', 'سير خارجي', 'كهرباء']),
      f('withGasket', 'جوان', 'Gasket', ['مع جوان', 'بدون جوان']),
      f('impellerMaterial', 'مادة الريشة', 'Impeller material', ['معدن', 'بلاستيك']),
    ],
  },
  {
    code: 'fuel-pump',
    nameAr: 'طلمبة بنزين',
    nameEn: 'Fuel pump',
    synonyms: ['طلمبة بنزين', 'قلب طلمبة', 'fuel pump'],
    guidedFields: [
      position(['داخل التانك', 'خارجية']),
      f('assembly', 'التجميعة', 'Assembly', ['قلب فقط', 'تجميعة كاملة مع العوامة']),
      f('pressureBar', 'الضغط (بار)', 'Pressure (bar)'),
    ],
  },
  {
    code: 'timing-belt-kit',
    nameAr: 'طقم كاتينة',
    nameEn: 'Timing belt kit',
    synonyms: ['كاتينة', 'سير كاتينة', 'طقم كاتينة', 'timing belt'],
    guidedFields: [
      f('teeth', 'عدد الأسنان', 'Teeth'),
      f('kitContents', 'محتويات الطقم', 'Kit contents', [
        'سير فقط',
        'سير وشدادات',
        'سير وشدادات وطلمبة مياه',
      ]),
      f('widthMm', 'العرض (مم)', 'Width (mm)'),
    ],
  },
  {
    code: 'clutch-kit',
    nameAr: 'طقم دبرياج',
    nameEn: 'Clutch kit',
    synonyms: ['دبرياج', 'طقم دبرياج', 'اسطوانة وديسك', 'clutch'],
    guidedFields: [
      f('diameterMm', 'القطر (مم)', 'Diameter (mm)'),
      f('kitContents', 'محتويات الطقم', 'Kit contents', [
        'اسطوانة وديسك',
        'اسطوانة وديسك وبلية',
        'مع دولاب',
      ]),
      f('splineTeeth', 'أسنان الشريحة', 'Spline teeth'),
    ],
  },
  {
    code: 'radiator',
    nameAr: 'رادياتير',
    nameEn: 'Radiator',
    synonyms: ['رادياتير', 'ردياتير', 'مبرد', 'radiator'],
    guidedFields: [
      f('transmission', 'الفتيس', 'Transmission', ['أوتوماتيك', 'مانيوال']),
      f('coreMaterial', 'مادة القلب', 'Core material', ['ألومنيوم', 'نحاس']),
      f('withFan', 'مروحة', 'Fan', ['مع مروحة', 'بدون مروحة']),
    ],
  },
  {
    code: 'control-arm',
    nameAr: 'مقصات',
    nameEn: 'Control arms',
    synonyms: ['مقص', 'مقصات', 'ذراع تحكم', 'control arm'],
    guidedFields: [
      axle(),
      side(),
      f('withBallJoint', 'بيضة', 'Ball joint', ['مع بيضة', 'بدون بيضة']),
      f('withBushings', 'جلب', 'Bushings', ['مع جلب', 'بدون جلب']),
    ],
  },
  {
    code: 'tie-rod-end',
    nameAr: 'بيض طرف / تيش دركسيون',
    nameEn: 'Tie rod ends',
    synonyms: ['بيض طرف', 'تيش دركسيون', 'طرف دركسيون', 'tie rod'],
    guidedFields: [
      side(),
      f('threadSize', 'مقاس السن', 'Thread size'),
      f('innerOuter', 'داخلي/خارجي', 'Inner/outer', ['خارجي', 'داخلي']),
    ],
  },
  {
    code: 'wheel-bearing',
    nameAr: 'بلي عجل',
    nameEn: 'Wheel bearings',
    synonyms: ['بلي عجل', 'رولمان بلي', 'صرة عجل', 'wheel bearing', 'hub'],
    guidedFields: [
      axle(),
      f('assembly', 'التجميعة', 'Assembly', ['بلية فقط', 'صرة كاملة']),
      f('absSensor', 'حساس ABS', 'ABS sensor', ['مع حساس', 'بدون حساس']),
    ],
  },
  {
    code: 'cv-joint',
    nameAr: 'كبالن',
    nameEn: 'CV joints',
    synonyms: ['كوبلن', 'كبالن', 'cv joint'],
    guidedFields: [
      side(),
      f('innerOuter', 'داخلي/خارجي', 'Inner/outer', ['خارجي', 'داخلي']),
      f('teeth', 'عدد الأسنان', 'Teeth'),
    ],
  },
  {
    code: 'ignition-coil',
    nameAr: 'موبينة / كويل إشعال',
    nameEn: 'Ignition coils',
    synonyms: ['موبينة', 'كويل', 'ملف إشعال', 'ignition coil'],
    guidedFields: [
      f('kind', 'النوع', 'Kind', ['قلم لكل بوجيه', 'موبينة مجمعة']),
      f('pins', 'عدد الأطراف', 'Pins', ['2', '3', '4']),
      f('quantityPerPack', 'عدد القطع', 'Pieces', ['1', '4']),
    ],
  },
  {
    code: 'lambda-sensor',
    nameAr: 'حساس أكسجين',
    nameEn: 'Oxygen (lambda) sensor',
    synonyms: ['حساس أكسجين', 'حساس شكمان', 'لامبدا', 'lambda sensor', 'o2 sensor'],
    guidedFields: [
      position(['قبل علبة البيئة', 'بعد علبة البيئة']),
      f('wires', 'عدد الأسلاك', 'Wires', ['2', '4', '5']),
      f('cableLengthMm', 'طول السلك (مم)', 'Cable length (mm)'),
    ],
  },
  {
    code: 'headlamp',
    nameAr: 'فوانيس أمامية',
    nameEn: 'Headlamps',
    synonyms: ['فانوس', 'فوانيس', 'كشاف أمامي', 'headlamp', 'headlight'],
    guidedFields: [
      side(),
      f('lightSource', 'مصدر الإضاءة', 'Light source', ['هالوجين', 'LED', 'زينون']),
      f('withMotor', 'موتور ضبط', 'Levelling motor', ['مع موتور', 'بدون موتور']),
      f('daytimeRunning', 'إضاءة نهارية', 'DRL', ['يوجد', 'لا يوجد']),
    ],
  },
  {
    code: 'wiper-blade',
    nameAr: 'مساحات',
    nameEn: 'Wiper blades',
    synonyms: ['مساحة', 'مساحات', 'ريشة مساحة', 'wiper'],
    guidedFields: [
      position(['سائق', 'راكب', 'خلفية']),
      f('lengthInch', 'الطول (بوصة)', 'Length (inch)', ['16', '18', '20', '22', '24', '26']),
      f('kind', 'النوع', 'Kind', ['عادية', 'فلات']),
    ],
  },
  {
    code: 'ac-compressor',
    nameAr: 'كمبروسر تكييف',
    nameEn: 'A/C compressor',
    synonyms: ['كمبروسر تكييف', 'كباس تكييف', 'ac compressor'],
    guidedFields: [
      f('pulleyGrooves', 'مجاري الطنبورة', 'Pulley grooves'),
      f('refrigerant', 'الفريون', 'Refrigerant', ['R134a', 'R1234yf']),
      f('clutch', 'الكلاتش', 'Clutch', ['مع كلاتش', 'بدون كلاتش']),
    ],
  },
];

export const partTypeByCode = (code: string): PartType | undefined =>
  PART_TYPES.find((t) => t.code === code);

export const GUIDED_FIELD_VALUE_MAX = 120;

/**
 * Guided fields are directed facts for one part type, not a free-form
 * dealer claim channel. Only that type's declared keys may be stored or
 * displayed; an invented key such as "trust" or "confirmed OEM fitment"
 * must never reach the buyer facts table unlabelled. Values are trimmed,
 * blank values dropped, and overlong values refused rather than truncated
 * into a different fact.
 */

const MOUNTING_TOKENS = new Set([
  'امامي',
  'خلفي',
  'يمين',
  'شمال',
  'يسار',
  'و',
  'front',
  'rear',
  'right',
  'left',
  'and',
]);
function canonicalMountingValue(key: string, value: string): string | null {
  const tokens = normalizeText(value).split(/\s+/).filter(Boolean);
  if (!tokens.length || tokens.some((token) => !MOUNTING_TOKENS.has(token))) return null;
  const components = mountingComponents(value);
  if (key === 'mountingAxle') return components.axle;
  if (key === 'mountingSide') return components.side;
  return [components.axle, components.side].filter(Boolean).join(' ') || null;
}

export function normalizeGuidedFields(
  partTypeCode: string,
  input: Record<string, unknown> | null | undefined,
): { values: Record<string, string>; errors: string[] } {
  const type = partTypeByCode(partTypeCode);
  const allowed = new Set((type?.guidedFields ?? []).map((field) => field.key));
  const values: Record<string, string> = {};
  const errors: string[] = [];
  let legacyMounting: string | null = null;
  for (const [key, raw] of Object.entries(input ?? {})) {
    if (key === 'mountingPosition' && !allowed.has(key) && type) {
      /* Stored definitions from before the two-axis split carry one
         composite mountingPosition. It is read back into the declared
         axle/side fields instead of becoming an unknown-field refusal on
         every stored-offer recheck. */
      if (raw != null && typeof raw !== 'string') {
        errors.push('guided field mountingPosition must be text');
        continue;
      }
      const value = (raw ?? '').trim();
      if (!value) continue;
      if (value.length > GUIDED_FIELD_VALUE_MAX) {
        errors.push('guided field mountingPosition is too long');
        continue;
      }
      if (!canonicalMountingValue('mountingPosition', value)) {
        errors.push('guided field mountingPosition must state only its mounting components');
        continue;
      }
      legacyMounting = value;
      continue;
    }
    if (!allowed.has(key)) {
      errors.push(`unknown guided field for this part type: ${key}`);
      continue;
    }
    if (raw != null && typeof raw !== 'string') {
      errors.push(`guided field ${key} must be text`);
      continue;
    }
    const value = (raw ?? '').trim();
    if (!value) continue;
    if (value.length > GUIDED_FIELD_VALUE_MAX) {
      errors.push(`guided field ${key} is too long`);
      continue;
    }
    const field = type?.guidedFields.find((g) => g.key === key);
    if (field?.mounting && key === 'mountingPosition') {
      /* Non-axial types (fuel filter/pump, lambda sensor, wiper) declare
         their own mounting values («داخل التانك», «قبل علبة البيئة»,
         «سائق»): the axle/side token gate refused the very values the
         type suggests, so no offer of those types could state its
         mounting position. Only a declared suggestion, matched after
         text folding, is accepted — free compatibility prose in this
         field («يركب على كورولا مؤكد») still refuses. */
      const declared = field.suggestions.find(
        (suggestion) => normalizeText(suggestion) === normalizeText(value),
      );
      if (!declared) {
        errors.push(`guided field ${key} must state one of its declared mounting values`);
        continue;
      }
      values[key] = declared;
    } else if (field?.mounting) {
      const canonical = canonicalMountingValue(key, value);
      if (!canonical) {
        errors.push(`guided field ${key} must state only its mounting components`);
        continue;
      }
      values[key] = canonical;
    } else {
      values[key] = value;
    }
  }
  if (legacyMounting && type) {
    const components = mountingComponents(legacyMounting);
    for (const field of type.guidedFields.filter((g) => g.mounting)) {
      const derived =
        field.key === 'mountingAxle'
          ? components.axle
          : field.key === 'mountingSide'
            ? components.side
            : null;
      if (!derived) {
        errors.push(`legacy mounting position does not state ${field.key}: ${legacyMounting}`);
      } else if (values[field.key] && normalizeText(values[field.key]) !== normalizeText(derived)) {
        errors.push(`guided ${field.key} contradicts the legacy mounting position`);
      } else {
        values[field.key] = derived;
      }
    }
  }
  return { values, errors };
}

/** Canonical axle/side components stated by a mounting-position value. */
export function mountingComponents(value: string | null | undefined): {
  axle: string | null;
  side: string | null;
} {
  const tokens = new Set(
    normalizeText(value ?? '')
      .split(/\s+/)
      .filter(Boolean),
  );
  /* The conjunction rides on the next word («أمامي وخلفي» tokenises as
     وخلفي), so the canonical composite this module itself writes must
     read back as both components. */
  const front = tokens.has('امامي') || tokens.has('وامامي') || tokens.has('front');
  const rear = tokens.has('خلفي') || tokens.has('وخلفي') || tokens.has('rear');
  const right = tokens.has('يمين') || tokens.has('ويمين') || tokens.has('right');
  const left =
    tokens.has('شمال') ||
    tokens.has('وشمال') ||
    tokens.has('يسار') ||
    tokens.has('ويسار') ||
    tokens.has('left');
  return {
    axle: front && rear ? 'أمامي وخلفي' : front ? 'أمامي' : rear ? 'خلفي' : null,
    side: right && left ? 'يمين وشمال' : right ? 'يمين' : left ? 'شمال' : null,
  };
}

/** The one composite mounting position a fitment row stores. */
export function guidedMountingPosition(
  partTypeCode: string,
  guidedFields: Record<string, unknown> | null | undefined,
): string | undefined {
  const { values } = normalizeGuidedFields(partTypeCode, guidedFields);
  const composite = [values.mountingPosition, values.mountingAxle, values.mountingSide]
    .filter(Boolean)
    .join(' ')
    .trim();
  return composite || undefined;
}

/** Fold Arabic/Latin text for matching: alefs, ta marbuta, diacritics, case. */
export function normalizeText(input: string): string {
  return input
    .normalize('NFKC')
    .replace(/[ً-ٰٟ]/g, '')
    .replace(/ـ/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .toLowerCase()
    .replace(/[-_/]+/g, ' ')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** A part number as it is compared: no separators, no case, Arabic digits folded. */
export function normalizePartNumber(input: string): string {
  return input
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

export interface SynonymExpansion {
  /** Part-type codes the query names, directly or through a market synonym. */
  typeCodes: string[];
  /** Normalized free-text terms left over for name/number matching. */
  terms: string[];
  /** The query as a possible exact part number ('' when it cannot be one). */
  numberCandidate: string;
  /** Every exact-number reading of the query, longest first. */
  numberCandidates: string[];
}

/**
 * Expand a buyer query through the market synonyms. "بوجيهات" and "تيل فرامل"
 * are the baseline pair the owner named; every type carries its own list.
 * Longest synonym wins so "تيل فرامل" is not also read as the bare "تيل".
 */
export function expandSynonyms(query: string): SynonymExpansion {
  const normalized = normalizeText(query);
  const typeCodes: string[] = [];
  let rest = ` ${normalized} `;
  const synonyms = PART_TYPES.flatMap((t) =>
    [t.nameAr, t.nameEn, ...t.synonyms].map((s) => ({ code: t.code, term: normalizeText(s) })),
  ).sort((a, b) => b.term.length - a.term.length);
  for (const { code, term } of synonyms) {
    if (!term) continue;
    /* Market spelling carries the definite article and punctuation:
       «تيل الفرامل» and «بوجيهات،» name the same types as the bare forms. */
    const pattern = new RegExp(
      `(^|\\s)${term
        .split(' ')
        .map((word) => `(?:ال)?${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)
        .join('\\s+')}(?=\\s|$)`,
    );
    if (pattern.test(rest)) {
      if (!typeCodes.includes(code)) typeCodes.push(code);
      rest = rest.replace(pattern, ' ');
    }
  }
  const rawTerms = rest.split(/\s+/).filter(Boolean);
  /* A part number as buyers write it carries separators («ILZKR7B-11»,
     «12290-R48-H01») and often a maker or market word beside it («NGK
     ILZKR7B-11», «بوجيهات ILZKR7B-11», «تيل فرامل ATE 12345»). Reading the
     whole query as one number glues the maker onto it and the exact-number
     search never fires. Candidates are therefore each whitespace chunk of
     the original query that contains a digit (separators stripped), plus
     joins of consecutive digit chunks («ILZKR7B 11»). Chunks without a
     digit stay free-text terms, so the maker still has to match. */
  const chunks = query.split(/\s+/).filter(Boolean);
  const digitChunks = chunks
    .map((chunk) => normalizePartNumber(chunk))
    .filter((chunk) => /\d/.test(chunk));
  const candidates = new Set<string>(digitChunks);
  for (let i = 0; i + 1 < digitChunks.length; i += 1) {
    candidates.add(digitChunks.slice(i).join(''));
    candidates.add(digitChunks.slice(0, i + 2).join(''));
  }
  if (digitChunks.length > 1) candidates.add(digitChunks.join(''));
  const numberCandidates = [...candidates].sort((a, b) => b.length - a.length);
  /* Terms already inside a digit chunk are the number itself, not free text:
     requiring «ilzkr7b» and «11» in name/maker/model would exclude the very
     part carrying that exact number. */
  const covered = new Set(
    chunks
      .filter((chunk) => /\d/.test(normalizePartNumber(chunk)))
      .flatMap((chunk) => normalizeText(chunk).split(/\s+/).filter(Boolean)),
  );
  const terms = rawTerms.filter((term) => !covered.has(term));
  return {
    typeCodes,
    terms,
    numberCandidate: numberCandidates[0] ?? '',
    numberCandidates,
  };
}

export interface PartIdentity {
  partTypeCode: string;
  marketName: string;
  manufacturer: string;
  partModel?: string | null;
  manufacturerNumber?: string | null;
  oemNumber?: string | null;
  alternateNumbers?: string[];
  noVisibleNumber?: boolean;
  guidedFields?: Record<string, string>;
}

/**
 * The fingerprint that links offers of the same part under one definition.
 * Identity is type + manufacturer + the strongest number available, with
 * number namespaces kept apart: a manufacturer number, an OEM number and an
 * alternate (cross-reference) number are different claims, so an alternate
 * that merely equals another part's manufacturer number must never inherit
 * that definition's reviewed fitments. An alternate-only identity therefore
 * falls back to model + guided discriminators + the alternate itself. The
 * guided discriminators (mounting side above all) always count, numbered or
 * not, so a front and a rear variant sharing a number never merge.
 */
export function partFingerprint(identity: PartIdentity): string {
  const manufacturerNumber = normalizePartNumber(identity.manufacturerNumber ?? '');
  const oemNumber = normalizePartNumber(identity.oemNumber ?? '');
  const alternateNumber = normalizePartNumber(
    (identity.alternateNumbers ?? []).find((n) => normalizePartNumber(n)) ?? '',
  );
  const guided = Object.entries(
    normalizeGuidedFields(identity.partTypeCode, identity.guidedFields).values,
  )
    .filter(([, v]) => v && v.trim())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${normalizeText(v)}`)
    .join(';');
  const head = [identity.partTypeCode, normalizeText(identity.manufacturer)];
  const basis = manufacturerNumber
    ? [...head, `mfr:${manufacturerNumber}`, guided]
    : oemNumber
      ? [...head, `oem:${oemNumber}`, guided]
      : [
          ...head,
          `model:${normalizeText(identity.partModel ?? identity.marketName)}`,
          guided,
          ...(alternateNumber ? [`alt:${alternateNumber}`] : []),
        ];
  return createHash('sha256').update(basis.join('|')).digest('hex');
}

export type PhotoKind = 'full' | 'label' | 'mounting' | 'defect' | 'other';
export interface OfferPhoto {
  kind: PhotoKind;
  url: string;
}

/**
 * One identity per photo file, however it is spelled. The same URL repeated
 * under full/label/mounting kinds is still one picture: it cannot satisfy
 * the three directed-photo gate or earn six photos' completeness points.
 * Uploaded files canonicalise across proxy/absolute/query spellings;
 * external URLs canonicalise scheme/host case, percent-encoding, query
 * order, and the fragment (never sent to the server).
 */
export function photoIdentityKey(url: string): string {
  const trimmed = String(url ?? '').trim();
  let parsed: URL | null = null;
  try {
    parsed = new URL(trimmed, 'https://vision.invalid');
  } catch {
    parsed = null;
  }
  let pathname = parsed ? parsed.pathname : (trimmed.split(/[?#]/, 1)[0] ?? trimmed);
  try {
    pathname = decodeURIComponent(pathname);
  } catch {
    /* keep the raw pathname */
  }
  const uploaded =
    /^(?:\/api(?:\/v1)?)?\/(part-offers|community)\/photos\/(parts|community)\/([\w-]+)\/([\w-]+\.(?:jpg|png|webp))\/?$/i.exec(
      pathname,
    );
  if (uploaded) return `uploaded:${uploaded[2].toLowerCase()}/${uploaded[3]}/${uploaded[4]}`;
  const cleanPath = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  /* The query string is not photo identity: the same external file
     spelled ?x=1 / ?x=2 / ?x=3 passed the three-photo gate and earned
     completeness per spelling. Signed URLs are refused elsewhere, so
     no legitimate distinct photo hides in the query. */
  /* The same file spelled with the protocol's default port or a
     trailing-dot host is still the same photo: it must not satisfy
     the three-photo gate or earn completeness three times. */
  const originHost = parsed ? parsed.hostname.toLowerCase().replace(/\.$/, '') : '';
  const originPort =
    parsed &&
    parsed.port &&
    !(
      (parsed.protocol === 'https:' && parsed.port === '443') ||
      (parsed.protocol === 'http:' && parsed.port === '80')
    )
      ? `:${parsed.port}`
      : '';
  /* http and https spellings of one host file are one photo too. */
  const origin =
    parsed && /^https?:$/.test(parsed.protocol) && parsed.hostname !== 'vision.invalid'
      ? `https://${originHost}${originPort}`
      : '';
  return `${origin}${cleanPath}`;
}

/** First occurrence wins; later spellings/kinds of the same file are ignored. */
export function distinctOfferPhotos(photos: OfferPhoto[] | undefined): OfferPhoto[] {
  const seen = new Set<string>();
  const distinct: OfferPhoto[] = [];
  for (const photo of photos ?? []) {
    const key = photoIdentityKey(photo?.url ?? '');
    if (!key || seen.has(key)) continue;
    seen.add(key);
    distinct.push(photo);
  }
  return distinct;
}

export interface OfferDraft extends PartIdentity {
  fitments?: unknown[];
  photos?: OfferPhoto[];
  condition?: 'new' | 'used';
  quantity?: number | null;
  priceAmount?: number | null;
  city?: string | null;
  pickupAvailable?: boolean;
  deliveryAvailable?: boolean;
  warranty?: string | null;
  contactPhone?: string | null;
  description?: string | null;
  notes?: string | null;
  countryOfOrigin?: string | null;
  manufactureYear?: number | null;
}

/**
 * Completeness 0-100, shown to buyer and dealer alike. Identity and photos
 * weigh most; sale data and fitments complete the picture. The same score
 * feeds search ranking, so a fuller listing outranks a thinner one at equal
 * trust.
 */
export function completenessScore(offer: OfferDraft): number {
  const has = (v: unknown) => v !== undefined && v !== null && String(v).trim() !== '';
  let score = 0;
  if (has(offer.marketName)) score += 8;
  if (has(offer.manufacturer)) score += 8;
  if (has(offer.partModel)) score += 6;
  if (normalizePartNumber(offer.manufacturerNumber ?? '')) score += 12;
  if (normalizePartNumber(offer.oemNumber ?? '')) score += 10;
  if ((offer.alternateNumbers ?? []).some((n) => normalizePartNumber(n ?? ''))) score += 5;
  if (has(offer.countryOfOrigin)) score += 4;
  if (offer.manufactureYear) score += 4;
  /* Description/notes/other-fitments are unreviewed dealer text. A
     compatibility claim written there («يركب على كورولا») must not buy
     completeness or search ranking; only reviewed compatibility affects
     trust, through the separate trust rank. */
  const type = partTypeByCode(offer.partTypeCode);
  if (type && type.guidedFields.length) {
    const guided = normalizeGuidedFields(offer.partTypeCode, offer.guidedFields).values;
    const filled = type.guidedFields.filter((g) => has(guided[g.key])).length;
    score += Math.round((filled / type.guidedFields.length) * 10);
  }
  const photos = distinctOfferPhotos(offer.photos);
  score += Math.min(photos.length, 6) * 3; // up to 18, distinct files only
  if (photos.some((p) => p.kind === 'label')) score += 6;
  /* Dealer-submitted fitments are unreviewed at creation. They earn no
     completeness/ranking points; only reviewed compatibility may affect
     trust, and it does so through the separate trust rank. */
  if (offer.priceAmount !== undefined && offer.priceAmount !== null) score += 4;
  if (has(offer.city)) score += 2;
  if (has(offer.warranty)) score += 2;
  if (has(offer.contactPhone)) score += 2;
  return Math.min(100, score);
}

/**
 * A supplied part number must survive normalization: "---" is not a number,
 * cannot be exact-searched, and would silently drop the fingerprint to the
 * model/guided basis. Alternate numbers are bounded like the main numbers.
 */
export function partNumberErrors(offer: PartIdentity): string[] {
  const errors: string[] = [];
  const supplied: [string, string | null | undefined][] = [
    ['manufacturer number', offer.manufacturerNumber],
    ['OEM number', offer.oemNumber],
    ...(offer.alternateNumbers ?? []).map(
      (n, i) => [`alternate number ${i + 1}`, n] as [string, string],
    ),
  ];
  for (const [label, value] of supplied) {
    if (value === undefined || value === null || !String(value).trim()) continue;
    if (String(value).trim().length > 120) errors.push(`${label} is too long`);
    else if (!normalizePartNumber(String(value)))
      errors.push(`${label} must contain a letter or digit`);
  }
  return errors;
}

export interface SubmissionCheck {
  ok: boolean;
  errors: string[];
  /** "No visible number" (or a used part without defect photos) is reviewed harder. */
  stricterReview: boolean;
}

/** What a dealer must supply before an offer may enter review. */
export function checkSubmission(offer: OfferDraft): SubmissionCheck {
  const errors: string[] = [];
  const has = (v: unknown) => v !== undefined && v !== null && String(v).trim() !== '';
  if (!partTypeByCode(offer.partTypeCode)) errors.push('unknown part type');
  if (!has(offer.marketName)) errors.push('market name is required');
  if (!has(offer.manufacturer)) errors.push('manufacturer is required');
  const validNumber = (v: string | null | undefined) => Boolean(normalizePartNumber(v ?? ''));
  if (
    !has(offer.partModel) &&
    !validNumber(offer.manufacturerNumber) &&
    !validNumber(offer.oemNumber)
  )
    errors.push('part model or a number is required');
  const anyNumber =
    validNumber(offer.manufacturerNumber) ||
    validNumber(offer.oemNumber) ||
    (offer.alternateNumbers ?? []).some(validNumber);
  errors.push(...partNumberErrors(offer));
  if (!anyNumber && !offer.noVisibleNumber)
    errors.push('at least one number is required, or declare no visible number');
  const photos = distinctOfferPhotos(offer.photos);
  if ((offer.photos ?? []).length !== photos.length)
    errors.push('the same photo cannot be submitted more than once');
  if (photos.length < 3) errors.push('at least 3 photos are required');
  for (const kind of ['full', 'label', 'mounting'] as PhotoKind[]) {
    if (!photos.some((p) => p.kind === kind))
      errors.push(`a ${kind} photo is required (full part, label/number, mounting/connector)`);
  }
  if (offer.condition === 'used' && !photos.some((p) => p.kind === 'defect'))
    errors.push('a used part needs a defect photo');
  const namedFitments = (offer.fitments ?? []).filter((f) => {
    const fit = f as { carBrand?: unknown; carModel?: unknown; isExclusion?: unknown } | null;
    /* An exclusion alone states where a part does NOT fit; it is not a
       positive compatibility and cannot satisfy the one-fitment gate. */
    if (fit?.isExclusion) return false;
    /* Stored rows re-checked here carry no names (count-only placeholders);
       a submitted fitment with blank brand/model names no car at all and
       must not satisfy the one-fitment gate. */
    return !fit || (fit.carBrand === undefined && fit.carModel === undefined)
      ? true
      : has(fit.carBrand) && has(fit.carModel);
  });
  if (namedFitments.length === 0) errors.push('at least one car fitment is required');
  /* Mounting position is a basic filter for the types that carry it
     (front/rear brake pads, left/right shocks): an offer without it can
     never satisfy that filter and shows no position, so it may not enter
     review. The guided field or every named fitment may carry it. */
  const type = partTypeByCode(offer.partTypeCode);
  const guidedNormalization = normalizeGuidedFields(offer.partTypeCode, offer.guidedFields);
  const mountingFields = type?.guidedFields.filter((g) => g.mounting) ?? [];
  if (mountingFields.length) {
    const guidedValues = guidedNormalization.values;
    const guidedComplete = mountingFields.every((g) => has(guidedValues[g.key]));
    const fitments = (offer.fitments ?? []) as {
      mountingPosition?: unknown;
      isExclusion?: unknown;
    }[];
    const named = fitments.filter((fit) => fit && !fit.isExclusion);
    /* A fitment composite covers an axis only when it states that axis:
       «أمامي» alone does not prove the side of a shock absorber. */
    const covers = (value: unknown) =>
      has(value) &&
      mountingFields.every((g) => {
        if (g.key === 'mountingAxle') return Boolean(mountingComponents(String(value)).axle);
        if (g.key === 'mountingSide') return Boolean(mountingComponents(String(value)).side);
        return true;
      });
    const everyFitment = named.length > 0 && named.every((fit) => covers(fit.mountingPosition));
    if (!guidedComplete && !everyFitment)
      errors.push('mounting position is required for this part type');
    const guidedComponents = mountingComponents(
      guidedMountingPosition(offer.partTypeCode, offer.guidedFields),
    );
    const contradicts = named.some((fit) => {
      if (!has(fit.mountingPosition)) return false;
      const fitComponents = mountingComponents(String(fit.mountingPosition));
      if (
        guidedComponents.axle &&
        fitComponents.axle &&
        normalizeText(guidedComponents.axle) !== normalizeText(fitComponents.axle)
      )
        return true;
      if (
        guidedComponents.side &&
        fitComponents.side &&
        normalizeText(guidedComponents.side) !== normalizeText(fitComponents.side)
      )
        return true;
      /* One-axis types keep the exact-position contradiction rule. */
      return (
        mountingFields.length === 1 &&
        mountingFields[0].key === 'mountingPosition' &&
        has(guidedValues.mountingPosition) &&
        normalizeText(String(fit.mountingPosition)) !==
          normalizeText(String(guidedValues.mountingPosition))
      );
    });
    if (contradicts)
      errors.push('guided mounting position contradicts a fitment mounting position');
  }
  for (const fit of (offer.fitments ?? []) as { yearFrom?: unknown; yearTo?: unknown }[]) {
    const from = Number(fit?.yearFrom);
    const to = Number(fit?.yearTo);
    if (
      fit?.yearFrom !== undefined &&
      fit?.yearFrom !== null &&
      fit?.yearTo !== undefined &&
      fit?.yearTo !== null &&
      Number.isFinite(from) &&
      Number.isFinite(to) &&
      from > to
    )
      errors.push('fitment year range is reversed');
  }
  errors.push(...guidedNormalization.errors);
  if (
    offer.quantity === undefined ||
    offer.quantity === null ||
    !Number.isInteger(offer.quantity) ||
    offer.quantity <= 0
  )
    errors.push('a positive quantity is required');
  if (offer.priceAmount === undefined || offer.priceAmount === null || !(offer.priceAmount > 0))
    errors.push('a positive price is required');
  if (!has(offer.city)) errors.push('city / pickup place is required');
  if (!has(offer.contactPhone)) errors.push('dealer contact phone is required');
  return { ok: errors.length === 0, errors, stricterReview: Boolean(offer.noVisibleNumber) };
}

export type TrustLevel = 'oem' | 'reviewed' | 'dealer_claim';
export const TRUST_RANK: Record<TrustLevel, number> = { oem: 3, reviewed: 2, dealer_claim: 1 };

/**
 * Compatibility trust, explicit and never upgraded silently: an OEM number
 * checked in review is `oem`; a fitment a reviewer checked is `reviewed`;
 * everything the dealer merely states is `dealer_claim`. A transferred
 * reference claim is always a dealer claim at best and stays reference-only.
 */
export function trustLevel(input: {
  oemNumber?: string | null;
  reviewed: boolean;
  referenceOnly?: boolean;
}): TrustLevel {
  if (input.referenceOnly) return 'dealer_claim';
  if (input.reviewed && input.oemNumber?.trim()) return 'oem';
  if (input.reviewed) return 'reviewed';
  return 'dealer_claim';
}

export const OFFER_TTL_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/** An offer lives 30 days from publishing or from the last availability confirmation. */
export function offerExpiresAt(from: Date): Date {
  return new Date(from.getTime() + OFFER_TTL_DAYS * DAY_MS);
}
export function isOfferExpired(expiresAt: Date | string, now: Date = new Date()): boolean {
  return new Date(expiresAt).getTime() <= now.getTime();
}
/** Confirming availability restarts the 30-day clock; it never stacks. */
export function confirmAvailability(now: Date = new Date()): {
  lastConfirmedAt: Date;
  expiresAt: Date;
} {
  return { lastConfirmedAt: now, expiresAt: offerExpiresAt(now) };
}

export type OfferStatus = 'draft' | 'in_review' | 'published' | 'sold' | 'suspended' | 'expired';

/** Legal status moves. Publishing only ever happens out of review. */
export const OFFER_TRANSITIONS: Record<OfferStatus, OfferStatus[]> = {
  draft: ['in_review'],
  in_review: ['published', 'draft', 'suspended'],
  published: ['sold', 'suspended', 'expired', 'in_review'],
  sold: [],
  suspended: ['in_review'],
  // Sold stays reachable from expired: whether the sweep has already run
  // must not decide if a dealer can record that the part is gone.
  expired: ['in_review', 'sold'],
};
export const canTransition = (from: OfferStatus, to: OfferStatus): boolean =>
  OFFER_TRANSITIONS[from]?.includes(to) ?? false;

export interface RankableOffer {
  exactNumberMatch: boolean;
  trust: TrustLevel;
  completeness: number;
  sameCity: boolean;
  /** Epoch ms of last confirmation / publishing; fresher wins. */
  freshnessAt: number;
  priceAmount: number;
}

/**
 * Buyer search order, exactly as specified: exact number > trust >
 * completeness > proximity > freshness > price (cheaper last, never first).
 */
export function compareOffers(a: RankableOffer, b: RankableOffer): number {
  if (a.exactNumberMatch !== b.exactNumberMatch) return a.exactNumberMatch ? -1 : 1;
  if (TRUST_RANK[a.trust] !== TRUST_RANK[b.trust]) return TRUST_RANK[b.trust] - TRUST_RANK[a.trust];
  if (a.completeness !== b.completeness) return b.completeness - a.completeness;
  if (a.sameCity !== b.sameCity) return a.sameCity ? -1 : 1;
  if (a.freshnessAt !== b.freshnessAt) return b.freshnessAt - a.freshnessAt;
  return a.priceAmount - b.priceAmount;
}
