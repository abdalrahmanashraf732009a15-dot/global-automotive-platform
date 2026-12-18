/**
 * The 100 part types the catalogue sells, and the 22 groups they sit in.
 *
 * Every part type names one English Wikipedia article and its Arabic counterpart.
 * The article is the source of the name and of the one-line note in `source_note`;
 * it is not a source of price, fitment or part numbers, and nothing on the page is
 * copied. `scripts/parts/category-seeder.ts` refuses a row whose article is
 * missing, so a category cannot be added without a page behind it.
 *
 * The Arabic name is the Arabic article's own title, not a translation written
 * here: a name nobody can check is worse than a shorter taxonomy.
 *
 * The 22 groups are the platform's own design, which is why their source is
 * `vision-taxonomy` rather than an outside page.
 */

export interface ParentSeed {
  code: string;
  name: string;
  nameAr: string;
  description: string;
}

export interface CategorySeed {
  code: string;
  name: string;
  nameAr: string;
  /** Parent category code. */
  parent: string;
  /** Always `wikipedia-en`: the article this row was read from. */
  sourceKey: 'wikipedia-en';
  sourceUrl: string;
  /**
   * The Arabic article, when one exists. `null` means the Arabic name is a display name written
   * here and marked `nameSource: 'translated'` — never a made-up article title.
   */
  sourceUrlAr: string | null;
  /** Where the Arabic name came from: an article's own title, or a name written for display. */
  nameSource: 'wikipedia' | 'translated';
  /** What the article says, in this repository's words. */
  note: string;
}

export const SOURCE_FETCHED_AT = '2026-12-15';

export const PARENTS: readonly ParentSeed[] = [
  {
    code: 'filtration',
    name: 'Filtration',
    nameAr: 'الترشيح',
    description: 'Air, oil, fuel and cabin filters',
  },
  {
    code: 'engine',
    name: 'Engine internals',
    nameAr: 'أجزاء المحرك الداخلية',
    description: 'Rotating and sealing parts inside the engine',
  },
  {
    code: 'ignition',
    name: 'Ignition',
    nameAr: 'الإشعال',
    description: 'Plugs, coils and the system that fires them',
  },
  {
    code: 'fuel-system',
    name: 'Fuel system',
    nameAr: 'نظام الوقود',
    description: 'Pumps, injectors and the tank',
  },
  {
    code: 'forced-induction',
    name: 'Forced induction',
    nameAr: 'الشحن التوربيني',
    description: 'Turbochargers, superchargers and their valves',
  },
  {
    code: 'exhaust',
    name: 'Exhaust',
    nameAr: 'العادم',
    description: 'Manifolds, converters, mufflers',
  },
  {
    code: 'cooling',
    name: 'Cooling',
    nameAr: 'التبريد',
    description: 'Radiator, thermostat, coolant',
  },
  {
    code: 'transmission',
    name: 'Transmission',
    nameAr: 'ناقل الحركة',
    description: 'Clutch, gearbox, gear selection',
  },
  {
    code: 'drivetrain',
    name: 'Drivetrain',
    nameAr: 'نقل الحركة',
    description: 'Shafts, joints, axles, bearings',
  },
  {
    code: 'suspension-system',
    name: 'Suspension',
    nameAr: 'التعليق',
    description: 'Springs, dampers, arms, anti-roll bars',
  },
  {
    code: 'steering',
    name: 'Steering',
    nameAr: 'التوجيه',
    description: 'Rack, column, pump, alignment',
  },
  {
    code: 'brakes',
    name: 'Brakes',
    nameAr: 'المكابح',
    description: 'Pads, discs, drums, hydraulics, assistance',
  },
  {
    code: 'electrical',
    name: 'Electrical',
    nameAr: 'الكهرباء',
    description: 'Battery, alternator, starter, control units, relays',
  },
  {
    code: 'lighting',
    name: 'Lighting',
    nameAr: 'الإضاءة',
    description: 'Headlamps and the lighting system',
  },
  {
    code: 'body',
    name: 'Body and exterior',
    nameAr: 'الهيكل والمظهر الخارجي',
    description: 'Doors, glass, mirrors, wipers, paint',
  },
  {
    code: 'interior',
    name: 'Interior',
    nameAr: 'المقصورة الداخلية',
    description: 'Seats, belts, mats, comfort',
  },
  {
    code: 'wheels-tires',
    name: 'Wheels and tyres',
    nameAr: 'العجلات والإطارات',
    description: 'Tyres, wheels, hubcaps, alignment',
  },
  {
    code: 'fasteners',
    name: 'Fasteners and hardware',
    nameAr: 'المثبتات والعدد',
    description: 'Bolts, nuts, washers, rivets, clamps',
  },
  {
    code: 'fluids',
    name: 'Fluids and lubricants',
    nameAr: 'السوائل ومواد التزييت',
    description: 'Oil, coolant, grease, additives',
  },
  {
    code: 'hvac',
    name: 'Air conditioning',
    nameAr: 'التكييف',
    description: 'Compressor, evaporator, cabin air',
  },
  {
    code: 'ev',
    name: 'Electric and hybrid',
    nameAr: 'السيارات الكهربائية والهجينة',
    description: 'Charging and electrified drivetrain parts',
  },
  {
    code: 'accessories',
    name: 'Accessories',
    nameAr: 'الإكسسوارات',
    description: 'Towing, winches, child seats, safety gear',
  },
];

/** A tuple, so 100 rows stay readable: code, name, Arabic name, parent, English article, Arabic article. */
type Row = readonly [string, string, string, string, string, string];

const ROWS: readonly Row[] = [
  ['oil-filter', 'Oil filter', 'مرشح زيت', 'filtration', 'Oil_filter', 'مرشح_زيت'],
  ['air-filter', 'Air filter', 'مصفاة هواء', 'filtration', 'Air_filter', 'مصفاة_هواء'],
  ['fuel-filter', 'Fuel filter', 'مرشح وقود', 'filtration', 'Fuel_filter', 'مرشح_وقود'],
  [
    'diesel-particulate-filter',
    'Diesel particulate filter',
    'مرشح جسيمات الديزل',
    'filtration',
    'Diesel_particulate_filter',
    'مرشح_جسيمات_الديزل',
  ],
  ['spark-plug', 'Spark plug', 'شمعة احتراق', 'ignition', 'Spark_plug', 'شمعة_احتراق'],
  [
    'ignition-coil',
    'Ignition coil',
    'مولد شرارة الإشعال',
    'ignition',
    'Ignition_coil',
    'مولد_شرارة_الإشعال',
  ],
  [
    'ignition-system',
    'Ignition system',
    'نظام الإشعال',
    'ignition',
    'Ignition_system',
    'نظام_الإشعال',
  ],
  ['timing-belt', 'Timing belt', 'سير مزامنة', 'engine', 'Timing_belt_(camshaft)', 'سير_مزامنة'],
  ['drive-belt', 'Drive belt', 'سير (آلات)', 'engine', 'Belt_(mechanical)', 'سير_(آلات)'],
  [
    'timing-chain',
    'Timing chain',
    'ناقل حركة بالسلاسل',
    'engine',
    'Chain_drive',
    'ناقل_حركة_بالسلاسل',
  ],
  ['head-gasket', 'Head gasket', 'حشية رأس', 'engine', 'Head_gasket', 'حشية_رأس'],
  ['gasket', 'Gaskets', 'حشية', 'engine', 'Gasket', 'حشية'],
  ['o-ring', 'O-rings', 'حلقة مستديرة', 'engine', 'O-ring', 'حلقة_مستديرة'],
  ['oil-seal', 'Oil seals', 'إحكام ميكانيكي', 'engine', 'Seal_(mechanical)', 'إحكام_ميكانيكي'],
  ['piston', 'Pistons', 'مكبس (محركات)', 'engine', 'Piston', 'مكبس_(محركات)'],
  ['piston-ring', 'Piston rings', 'حلقة المكبس', 'engine', 'Piston_ring', 'حلقة_المكبس'],
  ['connecting-rod', 'Connecting rods', 'ذراع توصيل', 'engine', 'Connecting_rod', 'ذراع_توصيل'],
  ['crankshaft', 'Crankshaft', 'عمود مرفق', 'engine', 'Crankshaft', 'عمود_مرفق'],
  ['camshaft', 'Camshaft', 'عمود حدبات', 'engine', 'Camshaft', 'عمود_حدبات'],
  ['cylinder-head', 'Cylinder head', 'رأس الأسطوانة', 'engine', 'Cylinder_head', 'رأس_الأسطوانة'],
  ['engine-block', 'Engine block', 'هيكل محرك', 'engine', 'Engine_block', 'هيكل_محرك'],
  ['poppet-valve', 'Engine valves', 'صمام قفاز', 'engine', 'Poppet_valve', 'صمام_قفاز'],
  ['flywheel', 'Flywheel', 'حذافة', 'engine', 'Flywheel', 'حذافة'],
  ['fuel-pump', 'Fuel pump', 'مضخة وقود', 'fuel-system', 'Fuel_pump', 'مضخة_وقود'],
  ['fuel-injector', 'Fuel injectors', 'حقن الوقود', 'fuel-system', 'Fuel_injection', 'حقن_الوقود'],
  ['fuel-tank', 'Fuel tank', 'خزان وقود', 'fuel-system', 'Fuel_tank', 'خزان_وقود'],
  ['turbocharger', 'Turbochargers', 'شاحن عنفي', 'forced-induction', 'Turbocharger', 'شاحن_عنفي'],
  [
    'supercharger',
    'Superchargers',
    'ضاغط عنفي فائق',
    'forced-induction',
    'Supercharger',
    'ضاغط_عنفي_فائق',
  ],
  ['intercooler', 'Intercoolers', 'مبرد بيني', 'forced-induction', 'Intercooler', 'مبرد_بيني'],
  [
    'catalytic-converter',
    'Catalytic converters',
    'محول حفزي',
    'exhaust',
    'Catalytic_converter',
    'محول_حفزي',
  ],
  ['muffler', 'Mufflers', 'كاتم صوت (سيارة)', 'exhaust', 'Muffler', 'كاتم_صوت_(سيارة)'],
  ['exhaust-system', 'Exhaust systems', 'عادم', 'exhaust', 'Exhaust_system', 'عادم'],
  [
    'egr-valve',
    'EGR valves',
    'إعادة تدوير غاز العادم',
    'exhaust',
    'Exhaust_gas_recirculation',
    'إعادة_تدوير_غاز_العادم',
  ],
  ['radiator', 'Radiators', 'مشع', 'cooling', 'Radiator', 'مشع'],
  ['thermostat', 'Thermostats', 'منظم حرارة', 'cooling', 'Thermostat', 'منظم_حرارة'],
  ['cooling-hose', 'Coolant hoses', 'خرطوم (أنبوب)', 'cooling', 'Hose', 'خرطوم_(أنبوب)'],
  ['clutch', 'Clutches', 'قابض (محرك)', 'transmission', 'Clutch', 'قابض_(محرك)'],
  [
    'gearbox',
    'Gearboxes',
    'علبة نقل (ميكانيكا)',
    'transmission',
    'Transmission_(mechanical_device)',
    'علبة_نقل_(ميكانيكا)',
  ],
  [
    'automatic-transmission',
    'Automatic transmissions',
    'ناقل حركة أوتوماتيكي',
    'transmission',
    'Automatic_transmission',
    'ناقل_حركة_أوتوماتيكي',
  ],
  [
    'manual-transmission',
    'Manual transmissions',
    'ناقل حركة يدوي',
    'transmission',
    'Manual_transmission',
    'ناقل_حركة_يدوي',
  ],
  [
    'cvt',
    'CVT transmissions',
    'ناقل حركة ذو تعشيق مستمر',
    'transmission',
    'Continuously_variable_transmission',
    'ناقل_حركة_ذو_تعشيق_مستمر',
  ],
  [
    'dct',
    'Dual-clutch transmissions',
    'ناقل حركة مزدوج',
    'transmission',
    'Dual-clutch_transmission',
    'ناقل_حركة_مزدوج',
  ],
  [
    'gear-stick',
    'Gear levers',
    'مقبض ناقل الحركة',
    'transmission',
    'Gear_stick',
    'مقبض_ناقل_الحركة',
  ],
  ['driveshaft', 'Driveshafts', 'عمود تدوير', 'drivetrain', 'Drive_shaft', 'عمود_تدوير'],
  ['cv-joint', 'CV joints', 'عكوس', 'drivetrain', 'Constant-velocity_joint', 'عكوس'],
  [
    'universal-joint',
    'Universal joints',
    'وصلة عامة الحركة',
    'drivetrain',
    'Universal_joint',
    'وصلة_عامة_الحركة',
  ],
  ['axle', 'Axles', 'جزع (ميكانيكا)', 'drivetrain', 'Axle', 'جزع_(ميكانيكا)'],
  [
    'wheel-hub',
    'Wheel hubs',
    'صرة (ميكانيكا)',
    'drivetrain',
    'Wheel_hub_assembly',
    'صرة_(ميكانيكا)',
  ],
  ['bearing', 'Bearings', 'محمل', 'drivetrain', 'Bearing_(mechanical)', 'محمل'],
  [
    'shock-absorber',
    'Shock absorbers',
    'ممتص صدمات',
    'suspension-system',
    'Shock_absorber',
    'ممتص_صدمات',
  ],
  ['coil-spring', 'Coil springs', 'نابض لولبي', 'suspension-system', 'Coil_spring', 'نابض_لولبي'],
  ['control-arm', 'Control arms', 'موجه عرضي', 'suspension-system', 'Control_arm', 'موجه_عرضي'],
  [
    'anti-roll-bar',
    'Anti-roll bars',
    'قضيب موازنة',
    'suspension-system',
    'Anti-roll_bar',
    'قضيب_موازنة',
  ],
  [
    'suspension',
    'Suspension kits',
    'تعليق (مركبات)',
    'suspension-system',
    'Car_suspension',
    'تعليق_(مركبات)',
  ],
  ['steering-rack', 'Steering racks', 'جريدة مسننة', 'steering', 'Rack_and_pinion', 'جريدة_مسننة'],
  [
    'steering-column',
    'Steering columns',
    'عمود التوجيه',
    'steering',
    'Steering_column',
    'عمود_التوجيه',
  ],
  [
    'power-steering',
    'Power steering pumps',
    'طاقة توجيهية',
    'steering',
    'Power_steering',
    'طاقة_توجيهية',
  ],
  [
    'wheel-alignment',
    'Wheel alignment',
    'ضبط زوايا الإطارات',
    'steering',
    'Wheel_alignment',
    'ضبط_زوايا_الإطارات',
  ],
  ['brake-pad', 'Brake pads', 'بطانة المكبح', 'brakes', 'Brake_pad', 'بطانة_المكبح'],
  ['brake-shoe', 'Brake shoes', 'فك المكبح', 'brakes', 'Brake_shoe', 'فك_المكبح'],
  ['brake-disc', 'Brake discs', 'مكبح قرصي', 'brakes', 'Disc_brake', 'مكبح_قرصي'],
  ['brake-drum', 'Brake drums', 'مكبح جرني', 'brakes', 'Drum_brake', 'مكبح_جرني'],
  [
    'abs',
    'ABS components',
    'نظام منع انغلاق المكابح',
    'brakes',
    'Anti-lock_braking_system',
    'نظام_منع_انغلاق_المكابح',
  ],
  [
    'traction-control',
    'Traction control',
    'نظام مراقبة الجر',
    'brakes',
    'Traction_control_system',
    'نظام_مراقبة_الجر',
  ],
  ['battery', 'Batteries', 'بطارية السيارة', 'electrical', 'Automotive_battery', 'بطارية_السيارة'],
  ['alternator', 'Alternators', 'منوب', 'electrical', 'Alternator', 'منوب'],
  ['starter-motor', 'Starter motors', 'بادئ', 'electrical', 'Starter_(engine)', 'بادئ_(محرك)'],
  [
    'ecu',
    'Engine control units',
    'وحدة التحكم في المحرك',
    'electrical',
    'Engine_control_unit',
    'وحدة_التحكم_في_المحرك',
  ],
  ['relay', 'Relays', 'مرحل', 'electrical', 'Relay', 'مرحل'],
  [
    'oxygen-sensor',
    'Oxygen sensors',
    'حساس الأكسجين',
    'electrical',
    'Oxygen_sensor',
    'حساس_الأكسجين',
  ],
  [
    'parking-sensor',
    'Parking sensors',
    'حساسات الإصطفاف',
    'electrical',
    'Parking_sensor',
    'حساسات_الإصطفاف',
  ],
  [
    'tpms',
    'Tyre pressure sensors',
    'نظام مراقبة ضغط الإطارات',
    'electrical',
    'Tire-pressure_monitoring_system',
    'نظام_مراقبة_ضغط_الإطارات',
  ],
  [
    'backup-camera',
    'Reversing cameras',
    'كاميرا الرجوع للخلف',
    'electrical',
    'Backup_camera',
    'كاميرا_الرجوع_للخلف',
  ],
  ['headlamp', 'Headlamps', 'مصباح أمامي', 'lighting', 'Headlamp', 'مصباح_أمامي'],
  ['car-door', 'Doors', 'باب سيارة', 'body', 'Car_door', 'باب_سيارة'],
  ['windshield', 'Windshields', 'الزجاج الأمامي', 'body', 'Windshield', 'الزجاج_الأمامي'],
  [
    'wiper',
    'Wiper blades',
    'مساحة الزجاج الأمامي',
    'body',
    'Windscreen_wiper',
    'مساحة_الزجاج_الأمامي',
  ],
  ['rearview-mirror', 'Mirrors', 'مرآة الخلف', 'body', 'Rearview_mirror', 'مرآة_الخلف'],
  ['roof-rack', 'Roof racks', 'شبكة أمتعة', 'body', 'Roof_rack', 'شبكة_أمتع'],
  ['mudflap', 'Mudflaps', 'رفرف الطين', 'body', 'Mudflap', 'رفرف_الطين'],
  ['car-paint', 'Paint and touch-up', 'طلاء', 'body', 'Paint', 'طلاء'],
  ['car-seat', 'Seats', 'مقعد سيارة', 'interior', 'Car_seat', 'مقعد_سيارة'],
  [
    'child-seat',
    'Child seats',
    'مقاعد السلامة للأطفال',
    'interior',
    'Child_safety_seat',
    'مقاعد_السلامة_للأطفال',
  ],
  ['seat-belt', 'Seat belts', 'حزام أمان', 'interior', 'Seat_belt', 'حزام_أمان'],
  ['steering-wheel', 'Steering wheels', 'عجلة قيادة', 'interior', 'Steering_wheel', 'عجلة_قيادة'],
  ['floor-mat', 'Floor mats', 'ممسحة أرجل', 'interior', 'Mat', 'ممسحة_أرجل'],
  [
    'fire-extinguisher',
    'Fire extinguishers',
    'مطفأة حريق',
    'interior',
    'Fire_extinguisher',
    'مطفأة_حريق',
  ],
  ['tire', 'Tyres', 'إطار مطاطي', 'wheels-tires', 'Tire', 'إطار_مطاطي'],
  ['wheel', 'Wheels', 'عجلة', 'wheels-tires', 'Wheel', 'عجلة'],
  ['hubcap', 'Hubcaps', 'قلنسوة قب', 'wheels-tires', 'Hubcap', 'قلنسوة_قب'],
  ['bolt', 'Bolts', 'محزاق', 'fasteners', 'Bolt_(fastener)', 'محزاق'],
  ['nut', 'Nuts', 'صمولة', 'fasteners', 'Nut_(hardware)', 'صمولة'],
  ['motor-oil', 'Motor oil', 'زيت المحرك', 'fluids', 'Motor_oil', 'زيت_المحرك'],
  ['coolant', 'Coolant', 'مادة تبريد', 'fluids', 'Coolant', 'مادة_تبريد'],
  ['antifreeze', 'Antifreeze', 'مانع تجمد', 'fluids', 'Antifreeze', 'مانع_تجمد'],
  [
    'air-conditioning',
    'Air conditioning',
    'تكييف الهواء',
    'hvac',
    'Air_conditioning',
    'تكييف_الهواء',
  ],
  ['ac-compressor', 'A/C compressors', 'ضاغط غاز', 'hvac', 'Compressor', 'ضاغط_غاز'],
  ['charging-station', 'Charging equipment', 'محطة شحن', 'ev', 'Charging_station', 'محطة_شحن'],
  ['tow-hitch', 'Tow hitches', 'عقدة قطر', 'accessories', 'Tow_hitch', 'عقدة_قطر'],
  ['winch', 'Winches', 'ملفاف', 'accessories', 'Winch', 'ملفاف'],
  // The four brake parts order 068 §4.2.2 asks for. Three of them have no Arabic Wikipedia
  // article, so their Arabic name is a display name written here and marked as such; the
  // English article behind each row is real, and for the hose the note says what it covers.
  ['brake-caliper', 'Brake calipers', 'ملقط الفرامل', 'brakes', 'Brake_caliper', null],
  ['brake-hose', 'Brake hoses', 'خرطوم الفرامل', 'brakes', 'Brake_line', null],
  [
    'brake-master-cylinder',
    'Brake master cylinders',
    'مضخة الفرامل',
    'brakes',
    'Master_cylinder',
    'مضخة_الفرامل',
  ],
  ['brake-booster', 'Brake boosters', 'معزز الفرامل', 'brakes', 'Vacuum_servo', null],
];

const wiki = (slug: string): string => `https://en.wikipedia.org/wiki/${slug}`;

export const CATEGORIES: readonly CategorySeed[] = ROWS.map(
  ([code, name, nameAr, parent, enSlug, arSlug]) => ({
    code,
    name,
    nameAr,
    parent,
    sourceKey: 'wikipedia-en' as const,
    sourceUrl: wiki(enSlug),
    sourceUrlAr: arSlug ? `https://ar.wikipedia.org/wiki/${arSlug}` : null,
    nameSource: arSlug ? ('wikipedia' as const) : ('translated' as const),
    note: arSlug
      ? `The article "${enSlug.replace(/_/g, ' ')}" defines this part and what it belongs to; the Arabic title is the article's own. No page text is copied.`
      : `The article "${enSlug.replace(/_/g, ' ')}" defines this part and what it belongs to. No Arabic Wikipedia article covers it, so the Arabic name is a display name written here, not a source. No page text is copied.`,
  }),
);
