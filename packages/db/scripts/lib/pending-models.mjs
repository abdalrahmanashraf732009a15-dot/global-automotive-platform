/**
 * The ten models whose identity against the live 595 is still pending
 * (canonical 2000 index v2: 1990 confirmed + these 10). They are held from
 * every import until the internal live-595 export resolves them — a ready
 * record naming one (Chevrolet Optra sits in the default manufacturer
 * batch) must not seed or import around that hold. Conversion may still
 * describe them; writing them to a database may not.
 */
export const PENDING_MODELS = [
  ['Dongfeng', 'Aeolus'],
  ['Ram', 'Van'],
  ['Chrysler', 'Voyager'],
  ['Bentley', 'Continental'],
  ['Daihatsu', 'Boon'],
  ['Daihatsu', 'Erga-J'],
  ['Mitsubishi', 'ASX'],
  ['Mitsubishi', 'Colt'],
  ['Chevrolet', 'Optra'],
  ['Isuzu', 'Pickup'],
];

const CORPORATE = new Set([
  'motor',
  'motors',
  'automobile',
  'automobiles',
  'automotive',
  'auto',
  'cars',
  'vehicles',
  'mobility',
  'company',
  'co',
  'corporation',
  'corp',
  'limited',
  'ltd',
  'llc',
  'inc',
  'group',
  'holdings',
  'gmbh',
  'trucks',
  /* Legal suffixes the export/pool/lookup lists already fold: without
     them here «Toyota SA Corolla» passed as a second model while
     «Toyota Motor Corolla» collided. */
  'sa',
  'ag',
  'bv',
]);

/* Cyrillic/Greek letters that look exactly like Latin ones («Оptra» with
   a Cyrillic О) are the same spelling to a reader; dropping them let a
   held model escape and a duplicate model seed. Fold the lookalikes. */
const HOMOGLYPHS = {
  а: 'a',
  е: 'e',
  о: 'o',
  р: 'p',
  с: 'c',
  у: 'y',
  х: 'x',
  к: 'k',
  м: 'm',
  н: 'h',
  т: 't',
  в: 'b',
  ѕ: 's',
  і: 'i',
  ј: 'j',
  һ: 'h',
  ԁ: 'd',
  α: 'a',
  β: 'b',
  ε: 'e',
  η: 'n',
  ι: 'i',
  κ: 'k',
  μ: 'u',
  ν: 'v',
  ο: 'o',
  ρ: 'p',
  τ: 't',
  υ: 'u',
  χ: 'x',
  ω: 'w',
  г: 'r',
  օ: 'o',
  ᴏ: 'o',
  ɑ: 'a',
  /* Small-caps lookalikes («ᴏᴘᴛʀᴀ», «ᴄᴏʟᴛ») read as the Latin name to a
     person; dropping them let a held model escape and split identity. */
  ᴀ: 'a',
  ʙ: 'b',
  ᴄ: 'c',
  ᴅ: 'd',
  ᴇ: 'e',
  ꜰ: 'f',
  ɢ: 'g',
  ʜ: 'h',
  ɪ: 'i',
  ᴊ: 'j',
  ᴋ: 'k',
  ʟ: 'l',
  ᴍ: 'm',
  ɴ: 'n',
  ᴘ: 'p',
  ʀ: 'r',
  ꜱ: 's',
  ᴛ: 't',
  ᴜ: 'u',
  ᴠ: 'v',
  ᴡ: 'w',
  ʏ: 'y',
  ᴢ: 'z',
  /* Armenian/Coptic/Cherokee lookalikes («ԱSX», «Ⲟptra», «Ꮯolt»,
     «Ꮙan»): dropping the uncovered letter let the held model escape
     and seed a second model. Keys are the lowercased forms, which is
     what foldHomoglyphs looks up. */
  ա: 'a',
  ⲟ: 'o',
  ꮯ: 'c',
  ꮙ: 'v',
  ꭺ: 'a',
  /* The rest of the Coptic alphabet reads as Latin too («Ⲥolt»,
     «Oⲣtra», «ⲀSX»): covering only ⲟ dropped the lookalike letter as
     a separator and the held model escaped as «olt»/«otra»/«sx». */
  ⲁ: 'a',
  ⲃ: 'b',
  ⲅ: 'g',
  ⲇ: 'd',
  ⲉ: 'e',
  ⲍ: 'z',
  ⲏ: 'h',
  ⲑ: 'th',
  ⲓ: 'i',
  ⲕ: 'k',
  ⲗ: 'l',
  ⲙ: 'm',
  ⲛ: 'n',
  ⲝ: 'x',
  ⲡ: 'p',
  ⲣ: 'p',
  ⲥ: 'c',
  ⲧ: 't',
  ⲩ: 'y',
  ⲫ: 'ph',
  ⲭ: 'x',
  ⲯ: 'ps',
  ⲱ: 'o',
  /* Greek final sigma and lunate sigma («Aeoluς», «ϲolt») are s/c to a
     reader; dropping them split the held spelling. */
  ς: 's',
  ϲ: 'c',
  ϳ: 'j',
};
export function foldHomoglyphs(value) {
  return [...String(value ?? '')].map((ch) => HOMOGLYPHS[ch.toLowerCase()] ?? ch).join('');
}

/* «Co1t»/«Chevro1et» is the held spelling with a digit standing in for l,
   like «0ptra» for o — and «A5X», «V4n», «Voy4ger», «Contin3ntal»,
   «Aeolu5» do the same with 5/4/3. Folded only beside a letter and only
   for the pending check, so a real model «X1» never merges with «XL» in
   general identity and a numeric name («Ram 1500») stays numeric. */
const DIGIT_LOOKALIKES = { 1: 'l', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b' };
function foldDigitLookalike(value) {
  const text = String(value ?? '');
  return [...text]
    .map((ch, i) => {
      const folded = DIGIT_LOOKALIKES[ch];
      if (!folded) return ch;
      const besideLetter = /[a-z]/i.test(text[i - 1] ?? '') || /[a-z]/i.test(text[i + 1] ?? '');
      return besideLetter ? folded : ch;
    })
    .join('');
}

function tokens(value) {
  return (
    foldHomoglyphs(value)
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      /* «Æolus» is Aeolus: the ligature letters the pool/export/lookup
         fold must fold here too, or the held model escapes by spelling. */
      .replace(/æ/gi, 'ae')
      .replace(/œ/gi, 'oe')
      .replace(/ß/gi, 'ss')
      .replace(/ł/gi, 'l')
      .replace(/ø/gi, 'o')
      .replace(/đ/gi, 'd')
      .replace(/ð/gi, 'd')
      .replace(/þ/gi, 'th')
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(Boolean)
      /* «0ptra»/«C0rolla» is the same spelling to a reader; a zero inside
       a letter token folds to o, a purely numeric token («300») stays. */
      .map((token) => (/[a-z]/.test(token) ? token.replace(/0/g, 'o') : token))
  );
}

function arabicKey(value) {
  return (
    String(value ?? '')
      .normalize('NFKD')
      .replace(/[ً-ٰٟـ]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      /* Persian ی/ک are the same letters to a reader («کولت» is Colt);
         the export and pool already fold them, the hold must too. */
      .replace(/ی/g, 'ي')
      .replace(/ک/g, 'ك')
      /* Extended Arabic letters are the same spelling to a reader:
         «ڤان» is Van, «بيكاپ» is Pickup, «ارجا چي» is Erga-J. */
      .replace(/ڤ/g, 'ف')
      .replace(/پ/g, 'ب')
      .replace(/چ/g, 'ج')
      .replace(/گ/g, 'ك')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      /* A doubled long-vowel letter is the same spelling («بوون» is
         Boon, «كوولت» is Colt); without folding, the held Arabic name
         escaped and counted beside its twin. */
      .replace(/وو+/g, 'و')
      .replace(/يي+/g, 'ي')
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
      .toLowerCase()
      .split(/[^a-z0-9؀-ۿ]+/)
      .filter(Boolean)
      /* «الاوبترا» is «أوبترا» with the definite article, not a second
       model escaping the hold. */
      .map((token) => (token.length > 4 && token.startsWith('ال') ? token.slice(2) : token))
      .join('')
  );
}

/* Brand spellings that are the same maker, not a second brand: a held
   Chevrolet Optra must not escape as «Chevy Optra», and the pool must not
   count Chevy Cruze beside Chevrolet Cruze. */
export const BRAND_ALIASES = new Map([
  ['chevy', 'chevrolet'],
  ['chev', 'chevrolet'],
  ['vw', 'volkswagen'],
  ['mercedes', 'mercedesbenz'],
  ['benz', 'mercedesbenz'],
  ['alfa', 'alfaromeo'],
  ['gwm', 'greatwall'],
  ['dfm', 'dongfeng'],
  ['mmc', 'mitsubishi'],
  /* «Mitsu Colt» and «Merc C-Class» are the same makers, not second
     brands a held model escapes under or a duplicate counts beside. */
  ['mitsu', 'mitsubishi'],
  ['merc', 'mercedesbenz'],
]);

export function foldBrandAlias(brandKey) {
  return BRAND_ALIASES.get(brandKey) ?? brandKey;
}

/* Arabic brand spellings for the makers identity code must recognise:
   the held ten's brands, plus the alias brands above. «شيفروليه Cruze»
   is Chevrolet Cruze, not a second brand whose duplicate hides a
   shortfall, and «شيفروليه Optra» is the held model. */
const BRAND_AR_NAMES = new Map([
  ['dongfeng', ['دونج فينج', 'دونغ فنغ', 'دونغفينغ', 'دونجفينج', 'دونغ فينج', 'دونج فنغ']],
  ['ram', ['رام']],
  ['chrysler', ['كرايسلر', 'كرايزلر', 'كرايسلير']],
  ['bentley', ['بنتلي', 'بينتلي', 'بينتلى']],
  ['daihatsu', ['دايهاتسو', 'ديهاتسو', 'دايهاتسوا']],
  ['mitsubishi', ['ميتسوبيشي', 'متسوبيشي', 'ميتسوبيشى']],
  ['chevrolet', ['شيفروليه', 'شيفرولية', 'شفروليه', 'شيفروليت', 'شيفورليه']],
  ['isuzu', ['ايسوزو', 'اسوزو']],
  ['volkswagen', ['فولكس فاجن', 'فولكس واجن']],
  ['mercedesbenz', ['مرسيدس', 'مرسيدس بنز']],
  ['toyota', ['تويوتا']],
  ['hyundai', ['هيونداي']],
  ['kia', ['كيا']],
  ['nissan', ['نيسان']],
  ['honda', ['هوندا']],
  ['ford', ['فورد']],
  ['bmw', ['بي ام دبليو', 'بي إم دبليو']],
  ['audi', ['اودي', 'أودي']],
  ['peugeot', ['بيجو']],
  ['renault', ['رينو']],
  ['fiat', ['فيات']],
  ['opel', ['اوبل', 'أوبل']],
  ['skoda', ['سكودا']],
  ['seat', ['سيات']],
  ['suzuki', ['سوزوكي']],
  ['mazda', ['مازدا']],
  ['subaru', ['سوبارو']],
  ['lexus', ['لكزس']],
  ['jeep', ['جيب']],
  ['dodge', ['دودج']],
  ['gmc', ['جي ام سي']],
  ['cadillac', ['كاديلاك']],
  ['landrover', ['لاند روفر']],
  ['porsche', ['بورش', 'بورشه']],
  ['volvo', ['فولفو']],
  ['jaguar', ['جاكوار']],
  ['mg', ['ام جي']],
  ['geely', ['جيلي']],
  ['changan', ['شانجان', 'تشانجان']],
  ['chery', ['شيري']],
  ['haval', ['هافال']],
  ['tesla', ['تسلا']],
  ['citroen', ['سيتروين']],
  ['dacia', ['داسيا']],
  ['infiniti', ['انفينيتي', 'إنفينيتي']],
  ['acura', ['اكيورا']],
  ['buick', ['بيويك']],
  ['lincoln', ['لينكولن']],
  ['mini', ['ميني']],
  ['alpine', ['البين']],
  /* Alias-brand targets and BYD in Arabic: «ألفا روميو Giulia» beside
     Alfa Romeo Giulia, «جريت وول Jolion» beside Great Wall Jolion and
     «بي واي دي Atto 3» beside BYD Atto 3 are one model each, not two
     brands inflating the count. */
  ['alfaromeo', ['ألفا روميو', 'الفا روميو']],
  ['greatwall', ['جريت وول', 'جريت وول موتورز']],
  ['byd', ['بي واي دي']],
]);

const KNOWN_BRAND_KEYS = new Set([
  ...PENDING_MODELS.map(([make]) => foldBrandAlias(tokens(make).join(''))),
  ...BRAND_ALIASES.keys(),
  ...BRAND_ALIASES.values(),
  ...BRAND_AR_NAMES.keys(),
  'alfaromeo',
  'greatwall',
]);

/**
 * The canonical key for a brand identity code recognises (alias, Arabic
 * spelling, or a held model's brand), or '' when it does not — callers
 * keep their own richer normalization for every other brand, so a maker
 * like Łódź is never degraded by this table.
 */
export function knownBrandKey(brand) {
  const brandTokens = tokens(brand).filter((token) => !CORPORATE.has(token));
  /* BMW's legal name is the same maker: «Bayerische Motoren Werke AG
     X3» beside «BMW X3» is one model, not two brands. */
  if (brandTokens.join('') === 'bayerischemotorenwerke') return 'bmw';
  const latin = foldBrandAlias(brandTokens.join(''));
  if (latin && KNOWN_BRAND_KEYS.has(latin)) return latin;
  /* A parent-company spelling («GM Chevrolet», «Chevrolet GM»,
     «Dodge Ram») is the same brand, not a second row splitting the
     pool/export or letting a held model escape: a known brand as the
     trailing or leading token sequence wins. */
  for (let i = 1; i < brandTokens.length; i++) {
    const tail = foldBrandAlias(brandTokens.slice(i).join(''));
    if (KNOWN_BRAND_KEYS.has(tail)) return tail;
    const head = foldBrandAlias(brandTokens.slice(0, i).join(''));
    if (KNOWN_BRAND_KEYS.has(head)) return head;
  }
  const ar = arabicKey(brand);
  for (const [key, names] of BRAND_AR_NAMES) {
    if (names.some((name) => arabicKey(name) === ar)) return key;
  }
  return '';
}

/**
 * Every spelling of this brand that may sit as a prefix inside a model
 * field: the brand as stated, its canonical form, its alias in either
 * direction, and its Arabic names. «Chevy Optra» under Chevrolet,
 * «Chevrolet Optra» under Chevy and «شيفروليه أوبترا» under either are
 * one model; stripping only the literal brand tokens let each spelling
 * escape the hold and duplicate the model.
 */
export function brandPrefixVariants(brand) {
  const variants = new Set();
  const stated = String(brand ?? '').trim();
  if (stated) variants.add(stated);
  const canonical = knownBrandKey(brand);
  if (canonical) {
    variants.add(canonical);
    if (canonical === 'mercedesbenz') variants.add('mercedes benz');
    for (const [alias, target] of BRAND_ALIASES) {
      if (target === canonical) variants.add(alias);
    }
    for (const name of BRAND_AR_NAMES.get(canonical) ?? []) variants.add(name);
  }
  return [...variants];
}

/* Strip a brand prefix (any spelling) at a token boundary, plus any
   legal suffix after it: «Toyota Motor Corolla» is Corolla, MG5 under
   MG keeps its name. Tokenization is the caller's, so each identity
   module keeps its own folding. */
export function stripBrandPrefixTokens(modelTokens, brand, tokenize) {
  /* Longest spelling first: «Mercedes-Benz GLC» under Mercedes must strip
     «mercedes benz», not «mercedes» leaving a phantom «benz glc» model. */
  const variants = brandPrefixVariants(brand)
    .map((variant) => tokenize(variant).filter((token) => !CORPORATE.has(token)))
    .filter((variantTokens) => variantTokens.length)
    .sort((a, b) => b.length - a.length || b.join('').length - a.join('').length);
  for (const variantTokens of variants) {
    if (
      modelTokens.length > variantTokens.length &&
      variantTokens.every((token, i) => modelTokens[i] === token)
    ) {
      let rest = modelTokens.slice(variantTokens.length);
      while (rest.length > 1 && CORPORATE.has(rest[0])) rest = rest.slice(1);
      return rest;
    }
  }
  return modelTokens;
}

/* A brand glued to the model with no separator («ChevroletCruze»,
   «ChevyCruze», «ToyotaCorolla») is the same model as the spaced
   spelling, so identity code must see the rest or it seeds/exports a
   second model. Only long brand spellings strip: a short prefix is
   part of real model names (MG5 under MG, Rampage under Ram), and
   those stay whole. Returns the rest, or '' when nothing strips. */
export function gluedBrandRest(joined, brand) {
  const value = String(joined ?? '');
  /* Arabic glued spelling («شيفروليهكورولا») is the same model as the
     spaced one; tokens() drops Arabic, so compare on the Arabic key.
     Longest spelling first, like the token strip. */
  const arValue = arabicKey(value);
  if (/[\u0600-\u06FF]/.test(value)) {
    const arVariants = brandPrefixVariants(brand)
      .map((variant) => arabicKey(variant))
      .filter((variantAr) => variantAr.length >= 3)
      .sort((a, b) => b.length - a.length);
    for (const variantAr of arVariants) {
      if (arValue.length - variantAr.length >= 2 && arValue.startsWith(variantAr)) {
        return arValue.slice(variantAr.length);
      }
    }
  }
  const variants = brandPrefixVariants(brand)
    .map((variant) => tokens(variant).join(''))
    .filter((variantJoined) => variantJoined.length >= 4)
    .sort((a, b) => b.length - a.length);
  for (const variantJoined of variants) {
    if (value.length - variantJoined.length >= 3 && value.startsWith(variantJoined)) {
      return value.slice(variantJoined.length);
    }
  }
  return '';
}

function identityKey(make, model) {
  const makeKey =
    knownBrandKey(make) ||
    foldBrandAlias(
      tokens(make)
        .filter((token) => !CORPORATE.has(token))
        .join(''),
    );
  const modelTokens = stripBrandPrefixTokens(tokens(model), make, tokens);
  return `${makeKey}/${modelTokens.join('')}`;
}

/* The held ten in Arabic spelling, paired with their brand: «أوبترا» under
   Chevrolet/شيفروليه is held, a Toyota named «فان» is not. Brand may be
   stated in either script; the model name is the Arabic one. */
const PENDING_AR = [
  ['Dongfeng', ['دونج فينج', 'دونغ فنغ', 'دونغفينغ', 'دونجفينج'], ['ايولوس', 'ايولس']],
  ['Ram', ['رام'], ['فان']],
  ['Chrysler', ['كرايسلر', 'كرايزلر'], ['فوياجر', 'فويجر', 'فوياجير', 'فوياجار']],
  ['Bentley', ['بنتلي', 'بينتلي'], ['كونتيننتال', 'كونتننتال', 'كونتينينتال', 'كونتنتال']],
  ['Daihatsu', ['دايهاتسو', 'ديهاتسو'], ['بون', 'بوون']],
  ['Daihatsu', ['دايهاتسو', 'ديهاتسو'], ['ارجاجي', 'ارجا جي', 'ايرجا جي', 'ارجا جاي', 'ارجاجاي']],
  ['Mitsubishi', ['ميتسوبيشي', 'متسوبيشي'], ['ايه اس اكس', 'ايهاساكس', 'اي اس اكس', 'اياساكس']],
  ['Mitsubishi', ['ميتسوبيشي', 'متسوبيشي'], ['كولت', 'كوولت']],
  ['Chevrolet', ['شيفروليه', 'شيفرولية', 'شفروليه', 'شيفروليت'], ['اوبترا', 'اوبتيرا', 'اوبتره']],
  ['Isuzu', ['ايسوزو', 'اسوزو'], ['بيك اب', 'بيكاب']],
];

/**
 * True when (brand, Arabic model name) is one of the held ten. Any suffix
 * after the held Arabic name («أوبترا LS», «بون 2024», «فان 1500») holds,
 * exactly like the Latin gate. A brand prefix folded into the Arabic
 * name («شيفروليه أوبترا», «Chevrolet أوبترا») is stripped first.
 */
export function isPendingModelAr(brand, modelAr) {
  let modelKey = arabicKey(modelAr);
  if (!modelKey) return false;
  const brandLatin = foldBrandAlias(
    tokens(brand)
      .filter((token) => !CORPORATE.has(token))
      .join(''),
  );
  const brandAr = arabicKey(brand);
  const canonical = knownBrandKey(brand);
  /* Strip the longest brand-spelling prefix the name carries. */
  const prefixes = [...brandPrefixVariants(brand).map((variant) => arabicKey(variant)), brandAr]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  for (const prefix of prefixes) {
    if (modelKey.length > prefix.length && modelKey.startsWith(prefix)) {
      modelKey = modelKey.slice(prefix.length);
      break;
    }
  }
  for (const [make, brandNames, modelNames] of PENDING_AR) {
    const makeKey = foldBrandAlias(tokens(make).join(''));
    const brandMatches =
      brandLatin === makeKey ||
      canonical === makeKey ||
      brandMatchesPending(brand, makeKey) ||
      brandNames.some((name) => arabicKey(name) === brandAr);
    if (!brandMatches) continue;
    /* A trim/qualifier in front («جديد أوبترا», «كلاسيك أوبترا») is the
       held model with a prefix, like a suffix: any token-boundary suffix
       of the name that starts with the held name holds, and a long held
       name glued inside a longer word holds too. */
    const arTokens = String(modelAr ?? '')
      .normalize('NFKD')
      .replace(/[ً-ٰٟـ]/g, '')
      .toLowerCase()
      .split(/[^a-z0-9؀-ۿ]+/)
      .filter(Boolean)
      .map((token) => arabicKey(token));
    const suffixes = arTokens.map((_, i) => arTokens.slice(i).join(''));
    if (
      modelNames.some((name) => {
        const held = arabicKey(name);
        return (
          suffixes.some((suffix) => suffix.startsWith(held)) ||
          modelKey.startsWith('الجديده' + held) ||
          modelKey.startsWith('الجديد' + held) ||
          (/^\d{4}/.test(modelKey) && modelKey.slice(4).startsWith(held)) ||
          (held.length >= 5 && modelKey.includes(held))
        );
      })
    )
      return true;
  }
  return false;
}

const PENDING_KEYS = new Set(PENDING_MODELS.map(([make, model]) => identityKey(make, model)));
const PENDING_TOKEN_LISTS = PENDING_MODELS.map(([make, model]) => ({
  make: foldBrandAlias(
    tokens(make)
      .filter((token) => !CORPORATE.has(token))
      .join(''),
  ),
  model: tokens(model),
}));

/* A parent-company prefix in the brand field («Dodge Ram», «GM
   Chevrolet») is still that brand: the held brand as the trailing
   token sequence (or glued on the end) matches, so the parent spelling
   cannot seed the held model under a second brand. */
/* The parent company alone in the brand field («GM»/Optra,
   «Stellantis»/Voyager, «FCA»/Van) is still that held brand. This map
   lives only in the pending hold, never in general brand identity, so
   GM Sierra does not merge with Chevrolet Sierra. */
const PENDING_PARENT_BRANDS = new Map([
  ['gm', ['chevrolet']],
  ['generalmotors', ['chevrolet']],
  ['general', ['chevrolet']],
  ['stellantis', ['chrysler', 'ram']],
  ['fca', ['chrysler', 'ram']],
  ['fiatchrysler', ['chrysler', 'ram']],
  ['fiatchryslerautomobiles', ['chrysler', 'ram']],
]);

export function brandMatchesPending(make, pendingMakeKey) {
  const makeTokens = tokens(make).filter((token) => !CORPORATE.has(token));
  const makeKey = knownBrandKey(make) || foldBrandAlias(makeTokens.join(''));
  if (makeKey === pendingMakeKey) return true;
  if ((PENDING_PARENT_BRANDS.get(makeKey) ?? []).includes(pendingMakeKey)) return true;
  for (const [makeName] of PENDING_MODELS) {
    if (foldBrandAlias(tokens(makeName).join('')) !== pendingMakeKey) continue;
    for (const variant of brandPrefixVariants(makeName)) {
      const variantTokens = tokens(variant).filter((token) => !CORPORATE.has(token));
      if (
        variantTokens.length &&
        makeTokens.length > variantTokens.length &&
        variantTokens.every(
          (token, i) => makeTokens[makeTokens.length - variantTokens.length + i] === token,
        )
      )
        return true;
      const variantJoined = variantTokens.join('');
      const makeJoined = makeTokens.join('');
      if (
        variantJoined.length >= 3 &&
        makeJoined.length > variantJoined.length &&
        makeJoined.endsWith(variantJoined)
      )
        return true;
    }
  }
  return false;
}

/* A qualifier before the held name («New Optra», «2024 Optra») is the
   held model with a marketing/year prefix, exactly like a suffix. */
const MODEL_QUALIFIERS = new Set(['new', 'all', 'next', 'generation', 'gen', 'my', 'the']);
/* Body variants are configurations of one model, never a second
   distinct model: «Corolla Sedan» beside «Corolla» must collide in
   pool/export identity instead of inflating the 595/2000 count. A
   lone body word («Pickup», «Van») is a model name and stays. */
const MODEL_BODY_SUFFIXES = new Set([
  'sedan',
  'hatchback',
  'wagon',
  'estate',
  'coupe',
  'convertible',
  'cabriolet',
  'roadster',
  'liftback',
  'fastback',
  'suv',
  'crossover',
  'minivan',
  'saloon',
  /* Canonical body_style values (0064) and common body synonyms are
     configurations too: «Hilux Pickup» / «Transit Van» / «A5 Sportback»
     beside the base model is one distinct model, not two. A lone
     «Pickup»/«Van» stays a model name (rest.length > 1 guards). */
  'mpv',
  'van',
  'pickup',
  'truck',
  'sportback',
  'avant',
  'combi',
  'variant',
  'targa',
  'spyder',
  'spider',
  /* «Corolla Hatch» / «308 SW» are body configurations too. */
  'hatch',
  'sw',
  /* A facelift is the same model refreshed, not a second distinct one. */
  'facelift',
]);
/* Cab configurations («Hilux Single/Crew/King/Extended/Double Cab») are
   body configurations of the pickup, exactly like «Double Cab» already
   folded; counting each cab apart inflates the distinct-model total. */
const MODEL_CAB_PREFIXES = new Set(['single', 'crew', 'king', 'extended', 'double']);
/* Trim words folded into the model field («Corolla LS») are a
   configuration, not a second model — the same reading the held gate
   gives «Optra LS». Only closed trim tokens strip; a word that can be
   a model («Cross») never does. */
const MODEL_TRIM_SUFFIXES = new Set([
  'ls',
  'lt',
  'ltz',
  'gl',
  'gls',
  'se',
  'sel',
  'xle',
  'le',
  'ex',
  'lx',
  'dx',
  'base',
  'premium',
  'luxury',
  'sport',
  'touring',
]);
export function stripModelIdentityTokens(modelTokens) {
  let rest = stripModelQualifiers(modelTokens);
  /* «Sedan Corolla» and «Corolla 2024» are Corolla with a body/year
     folded in, exactly like «Corolla Sedan» and «2024 Corolla». */
  while (rest.length > 1 && MODEL_BODY_SUFFIXES.has(rest[0])) rest = rest.slice(1);
  /* A trim word in front («LS Corolla») is the same configuration as
     behind it («Corolla LS»); folding only the suffix counted both. */
  while (rest.length > 1 && MODEL_TRIM_SUFFIXES.has(rest[0])) rest = rest.slice(1);
  /* Generation/door/body configurations in front («Mk8 Golf»,
     «Mark 8 Golf», «5-Door Corolla», «Double Cab Hilux») fold exactly
     like their suffix spellings; folding only the suffix counted the
     prefix form as a second model. */
  for (;;) {
    if (rest.length <= 1) break;
    const first = rest[0];
    const second = rest[1];
    if (
      /^(mk|mark|gen)\d+$/.test(first) ||
      /^my(19|20)\d{2}$/.test(first) ||
      /^\d+(doors?|dr)$/.test(first)
    ) {
      rest = rest.slice(1);
      continue;
    }
    if (
      rest.length > 2 &&
      ((['mark', 'mk', 'gen', 'generation', 'my'].includes(first) && /^\d+$/.test(second)) ||
        /* «12th Generation Corolla» is the generation in front. */
        (/^\d+(st|nd|rd|th)$/.test(first) && second === 'generation') ||
        (first === 'pick' && second === 'up') ||
        (MODEL_CAB_PREFIXES.has(first) && second === 'cab') ||
        (first === 'pre' && second === 'facelift') ||
        (/^\d+$/.test(first) && /^doors?$/.test(second)))
    ) {
      rest = rest.slice(2);
      continue;
    }
    break;
  }
  /* Generation and door-count suffixes («Golf Mk8», «Mark 8»,
     «Corolla 5-door») are configurations of the base model, exactly
     like body/trim/year suffixes; counting them apart inflates the
     distinct-model total. */
  for (;;) {
    if (rest.length <= 1) break;
    const last = rest[rest.length - 1];
    const prev = rest[rest.length - 2];
    /* «Corolla Pre-Facelift» strips as a pair; the single-token facelift
       strip below would otherwise leave a stray «pre» as identity. */
    if (rest.length > 2 && prev === 'pre' && last === 'facelift') {
      rest = rest.slice(0, -2);
      continue;
    }
    if (
      MODEL_BODY_SUFFIXES.has(last) ||
      MODEL_TRIM_SUFFIXES.has(last) ||
      /^(19|20)\d{2}$/.test(last) ||
      /^(mk|mark|gen)\d+$/.test(last) ||
      /^my(19|20)\d{2}$/.test(last) ||
      /^\d+(doors?|dr)$/.test(last)
    ) {
      rest = rest.slice(0, -1);
      continue;
    }
    if (
      rest.length > 2 &&
      ((['mark', 'mk', 'gen', 'generation', 'my'].includes(prev) && /^\d+$/.test(last)) ||
        /* «Corolla 12th Generation» / «Corolla Generation 12» name the
           generation, not a second model. */
        (/^\d+(st|nd|rd|th)$/.test(prev) && last === 'generation') ||
        /* «Hilux Pick-Up» / «Hilux Double Cab» tokenise the body into
           two words; the one-word «pickup» in the suffix set never
           matched them, so they counted as second models. */
        (prev === 'pick' && last === 'up') ||
        (MODEL_CAB_PREFIXES.has(prev) && last === 'cab') ||
        (prev === 'pre' && last === 'facelift') ||
        (/^\d+$/.test(prev) && /^doors?$/.test(last)))
    ) {
      rest = rest.slice(0, -2);
      continue;
    }
    break;
  }
  return stripModelQualifiers(rest);
}
function stripModelQualifiers(modelTokens) {
  let rest = modelTokens;
  for (;;) {
    if (rest.length <= 1) break;
    /* «Generation 12 Corolla» strips as a pair; removing the qualifier
       alone would leave the generation number as model identity. */
    if (rest.length > 2 && ['generation', 'gen'].includes(rest[0]) && /^\d+$/.test(rest[1])) {
      rest = rest.slice(2);
      continue;
    }
    if (MODEL_QUALIFIERS.has(rest[0]) || /^(19|20)\d{2}$/.test(rest[0])) {
      rest = rest.slice(1);
      continue;
    }
    break;
  }
  return rest;
}

/**
 * True when a brandless name is one of the held model names, in either
 * script («Optra», «أوبترا», «Van», slug «optra»). A bare name carries
 * no brand to pair with, so it cannot be matched against the live 595;
 * counting it toward the pool need would hide a real shortfall. The
 * same word under an explicit other brand is not held — that pairing
 * is isPendingModel's job.
 */
export function isPendingBareModel(rawValue) {
  const value = foldDigitLookalike(rawValue);
  const joined = stripModelQualifiers(tokens(value)).join('');
  const ar = arabicKey(value);
  if (!joined && !ar) return false;
  const bareTokens = stripModelQualifiers(tokens(value));
  for (const pending of PENDING_TOKEN_LISTS) {
    const pendingJoined = pending.model.join('');
    if (joined && joined.startsWith(pendingJoined)) return true;
    /* «LS Optra» brandless is the held name with a trim in front. */
    if (
      pending.model.length &&
      bareTokens.some((_, i) => pending.model.every((token, j) => bareTokens[i + j] === token))
    )
      return true;
  }
  /* A brandless name with the brand glued on («ChevroletOptra»,
     «RamVan») is the held model too — the same spelling isPendingModel
     holds when the brand arrives in its own field. Checked only
     against the known held names, so Ram Rampage stays free. */
  for (const [make, model] of PENDING_MODELS) {
    const pendingJoined = tokens(model).join('');
    for (const variant of brandPrefixVariants(make)) {
      const variantJoined = tokens(variant).join('');
      if (variantJoined && joined.startsWith(variantJoined + pendingJoined)) return true;
      const variantAr = arabicKey(variant);
      if (variantAr && ar.startsWith(variantAr)) {
        const rest = ar.slice(variantAr.length);
        /* Every held model of this brand, not only the first: Daihatsu
           Erga-J and Mitsubishi Colt are held in Arabic too. */
        const arEntries = PENDING_AR.filter(([m]) => m === make);
        if (arEntries.some((entry) => entry[2].some((name) => rest.startsWith(arabicKey(name)))))
          return true;
      }
    }
  }
  for (const [, , modelNames] of PENDING_AR) {
    if (ar && modelNames.some((name) => ar.startsWith(arabicKey(name)))) return true;
  }
  return false;
}

/**
 * True when (make, model) is one of the held ten, however spelled. A trim,
 * model year or body variant folded into the model field («Optra LS»,
 * «ASX 2024», «Optra Sedan», «Continental GT») is the held model until the
 * export resolves it, whatever trim the record states beside it.
 */
function isPendingModelFields(rawMake, rawModel, rawTrim) {
  const make = foldDigitLookalike(rawMake);
  const model = foldDigitLookalike(rawModel);
  const trim = rawTrim == null ? rawTrim : foldDigitLookalike(rawTrim);
  if (isPendingModelAr(make, model)) return true;
  if (trim != null && String(trim).trim() !== '' && isPendingModelAr(make, `${model} ${trim}`))
    return true;
  /* Field boundaries are spelling too: the full held name inside the
     model field under another declared brand («Toyota» / «Chevrolet
     Optra»), inside the brand field («Ram Van» / «1500»), or split
     between model and trim («Daihatsu» / «Erga» / «J») is the held
     model. The bare model word under an explicit other brand («Toyota
     Optra») stays free — only the full brand+model name holds here. */
  {
    const modelTokens = tokens(model);
    const modelJoined = modelTokens.join('');
    const makeTokens = tokens(make);
    const makeJoined = makeTokens.join('');
    const modelAr = arabicKey(model);
    const makeAr = arabicKey(make);
    for (const [pendingMake, pendingModel] of PENDING_MODELS) {
      const pendingJoined = tokens(pendingModel).join('');
      for (const variant of brandPrefixVariants(pendingMake)) {
        const variantTokens = tokens(variant).filter((token) => !CORPORATE.has(token));
        const fullTokens = [...variantTokens, ...tokens(pendingModel)];
        const fullJoined = variantTokens.join('') + pendingJoined;
        /* The full held name anywhere in either field, not only at its
           start: «New Chevrolet Optra» / «2024 Chevrolet Optra» under
           Toyota, or «New Chevrolet Optra» as the brand field, is the
           held model with a qualifier in front of the full name. */
        const containsFull = (fieldTokens) =>
          fieldTokens.length >= fullTokens.length &&
          fieldTokens.some((_, i) => fullTokens.every((token, j) => fieldTokens[i + j] === token));
        /* The boundary itself can sit one token inside the full name:
           «Daihatsu Erga» / «J», «Mitsubishi AS» / «X» and «Chevrolet
           Op» / «tra» are the held name split across the fields, so
           the concatenated fields are searched too. «Toyota Optra»
           stays free: the full brand+model name is not in it. */
        if (
          variantTokens.length &&
          fullTokens.length &&
          (containsFull(modelTokens) ||
            (fullJoined && modelJoined.includes(fullJoined)) ||
            containsFull(makeTokens) ||
            (fullJoined && makeJoined.includes(fullJoined)) ||
            containsFull([...makeTokens, ...modelTokens]) ||
            (fullJoined && (makeJoined + modelJoined).includes(fullJoined)))
        )
          return true;
        const variantAr = arabicKey(variant);
        if (variantAr) {
          const arEntries = PENDING_AR.filter(([m]) => m === pendingMake);
          const heldAr = arEntries.some((entry) =>
            entry[2].some(
              (name) =>
                modelAr.includes(variantAr + arabicKey(name)) ||
                makeAr.includes(variantAr + arabicKey(name)) ||
                (makeAr + modelAr).includes(variantAr + arabicKey(name)),
            ),
          );
          if (heldAr) return true;
        }
      }
    }
    if (trim != null && String(trim).trim() !== '') {
      const makeKeyForTrim =
        knownBrandKey(make) ||
        foldBrandAlias(makeTokens.filter((token) => !CORPORATE.has(token)).join(''));
      const combinedJoined = [...modelTokens, ...tokens(trim)].join('');
      for (const pending of PENDING_TOKEN_LISTS) {
        if (!brandMatchesPending(make, pending.make)) continue;
        if (combinedJoined.startsWith(pending.model.join(''))) return true;
      }
    }
  }
  if (PENDING_KEYS.has(identityKey(make, model))) return true;
  const makeKey =
    knownBrandKey(make) ||
    foldBrandAlias(
      tokens(make)
        .filter((token) => !CORPORATE.has(token))
        .join(''),
    );
  const rawModelTokens = tokens(model);
  const modelTokens = stripBrandPrefixTokens(rawModelTokens, make, tokens);
  for (const pending of PENDING_TOKEN_LISTS) {
    if (!brandMatchesPending(make, pending.make)) continue;
    const pendingJoined = pending.model.join('');
    /* A suffix glued on without a separator («OptraLS», «ASX2024»,
       «ContinentalGT») is the same held model as the spaced spelling,
       and so is a qualifier glued in front («NewOptra», «2024Optra»). */
    const joined = stripModelQualifiers(modelTokens).join('');
    if (joined === pendingJoined) return true;
    if (
      joined !== modelTokens.join('') &&
      (joined === pendingJoined || joined.startsWith(pendingJoined))
    )
      return true;
    /* A trim/qualifier in front («LS Optra», «Classic Optra», «GT
       Continental») or the held sequence anywhere in the field is the
       held model, like a suffix; model+trim combined covers «J Erga»
       with trim J. Brand already matched above, so «Toyota Optra»
       stays free. */
    const combinedTokens =
      trim != null && String(trim).trim() !== '' ? [...modelTokens, ...tokens(trim)] : modelTokens;
    if (
      pending.model.length &&
      combinedTokens.some((_, i) =>
        pending.model.every((token, j) => combinedTokens[i + j] === token),
      )
    )
      return true;
    const rawJoinedAll = modelTokens.join('');
    if (
      rawJoinedAll.length > pendingJoined.length &&
      rawJoinedAll.endsWith(pendingJoined) &&
      /^(new|allnew|nextgen|my)?(19|20)?\d{0,4}$/.test(
        rawJoinedAll.slice(0, -pendingJoined.length),
      ) &&
      rawJoinedAll.slice(0, -pendingJoined.length) !== ''
    )
      return true;
    if (joined.length > pendingJoined.length && joined.startsWith(pendingJoined)) return true;
    if (rawJoinedAll.length > pendingJoined.length && rawJoinedAll.endsWith(pendingJoined))
      return true;
    /* A brand prefix glued to the held name («ChevroletOptra»,
       «ChevyOptra», «RamVan») holds too — checked only against the
       known held names, never as a general glued-strip, so Ram
       Rampage never collapses onto «Page» and MG5 never onto «5». */
    const rawJoined = rawModelTokens.join('');
    for (const variant of brandPrefixVariants(make)) {
      const variantJoined = tokens(variant).join('');
      if (
        variantJoined &&
        rawJoined.startsWith(variantJoined + pendingJoined) &&
        rawJoined.length > variantJoined.length
      ) {
        return true;
      }
    }
    if (modelTokens.length <= pending.model.length) continue;
    if (!pending.model.every((token, i) => modelTokens[i] === token)) continue;
    /* Any suffix after a held model holds, whatever the stated trim says:
       «Optra LS» with trim LT, «Optra Magnum» and the body variant «Optra
       Sedan» are the held model until the live-595 export resolves it.
       Releasing a genuinely distinct sub-model needs a reviewer-approved
       exception, not a suffix-length or trim-match guess. */
    return true;
  }
  return false;
}

/**
 * Swapped fields are spelling too: make «Optra» / model «Chevrolet» is
 * the held Chevrolet Optra with its two fields transposed, and seeding
 * it would create a brand «Optra» carrying a model «Chevrolet». Check
 * the pair both ways; the bare model word under an explicit other
 * brand («Toyota Optra») stays free because the swapped pair
 * («Optra Toyota») matches no held brand+model.
 */
export function isPendingModel(rawMake, rawModel, rawTrim) {
  return (
    isPendingModelFields(rawMake, rawModel, rawTrim) ||
    isPendingModelFields(rawModel, rawMake, rawTrim)
  );
}
