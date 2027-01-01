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
]);

function tokens(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/* Brand spellings that are the same maker, not a second brand: a held
   Chevrolet Optra must not escape as «Chevy Optra», and the pool must not
   count Chevy Cruze beside Chevrolet Cruze. */
export const BRAND_ALIASES = new Map([
  ['chevy', 'chevrolet'],
  ['vw', 'volkswagen'],
  ['mercedes', 'mercedesbenz'],
]);

export function foldBrandAlias(brandKey) {
  return BRAND_ALIASES.get(brandKey) ?? brandKey;
}

function identityKey(make, model) {
  const makeTokens = tokens(make).filter((token) => !CORPORATE.has(token));
  let modelTokens = tokens(model);
  if (
    makeTokens.length &&
    modelTokens.length > makeTokens.length &&
    makeTokens.every((token, i) => modelTokens[i] === token)
  ) {
    modelTokens = modelTokens.slice(makeTokens.length);
    while (modelTokens.length > 1 && CORPORATE.has(modelTokens[0])) {
      modelTokens = modelTokens.slice(1);
    }
  }
  return `${foldBrandAlias(makeTokens.join(''))}/${modelTokens.join('')}`;
}

/* The held ten in Arabic spelling, paired with their brand: «أوبترا» under
   Chevrolet/شيفروليه is held, a Toyota named «فان» is not. Brand may be
   stated in either script; the model name is the Arabic one. */
const PENDING_AR = [
  ['Dongfeng', ['دونج فينج', 'دونغ فنغ'], ['ايولوس', 'ايولس']],
  ['Ram', ['رام'], ['فان']],
  ['Chrysler', ['كرايسلر'], ['فوياجر', 'فويجر']],
  ['Bentley', ['بنتلي'], ['كونتيننتال', 'كونتننتال']],
  ['Daihatsu', ['دايهاتسو'], ['بون']],
  ['Daihatsu', ['دايهاتسو'], ['ارجاجي', 'ارجا جي', 'ايرجا جي']],
  ['Mitsubishi', ['ميتسوبيشي'], ['ايه اس اكس', 'ايهاساكس']],
  ['Mitsubishi', ['ميتسوبيشي'], ['كولت']],
  ['Chevrolet', ['شيفروليه', 'شيفرولية', 'شفروليه'], ['اوبترا']],
  ['Isuzu', ['ايسوزو', 'اسوزو'], ['بيك اب', 'بيكاب']],
];

function arabicKey(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .toLowerCase()
    .split(/[^a-z0-9؀-ۿ]+/)
    .filter(Boolean)
    .join('');
}

/**
 * True when (brand, Arabic model name) is one of the held ten. Any suffix
 * after the held Arabic name («أوبترا LS», «بون 2024», «فان 1500») holds,
 * exactly like the Latin gate.
 */
export function isPendingModelAr(brand, modelAr) {
  const modelKey = arabicKey(modelAr);
  if (!modelKey) return false;
  const brandLatin = foldBrandAlias(
    tokens(brand)
      .filter((token) => !CORPORATE.has(token))
      .join(''),
  );
  const brandAr = arabicKey(brand);
  for (const [make, brandNames, modelNames] of PENDING_AR) {
    const makeKey = foldBrandAlias(tokens(make).join(''));
    const brandMatches =
      brandLatin === makeKey || brandNames.some((name) => arabicKey(name) === brandAr);
    if (!brandMatches) continue;
    if (modelNames.some((name) => modelKey.startsWith(arabicKey(name)))) return true;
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

/**
 * True when (make, model) is one of the held ten, however spelled. A trim,
 * model year or body variant folded into the model field («Optra LS»,
 * «ASX 2024», «Optra Sedan», «Continental GT») is the held model until the
 * export resolves it, whatever trim the record states beside it.
 */
export function isPendingModel(make, model, trim) {
  if (isPendingModelAr(make, model)) return true;
  if (PENDING_KEYS.has(identityKey(make, model))) return true;
  const makeKey = foldBrandAlias(
    tokens(make)
      .filter((token) => !CORPORATE.has(token))
      .join(''),
  );
  let modelTokens = tokens(model);
  const makeTokens = tokens(make).filter((token) => !CORPORATE.has(token));
  if (
    makeTokens.length &&
    modelTokens.length > makeTokens.length &&
    makeTokens.every((token, i) => modelTokens[i] === token)
  ) {
    modelTokens = modelTokens.slice(makeTokens.length);
    while (modelTokens.length > 1 && CORPORATE.has(modelTokens[0])) {
      modelTokens = modelTokens.slice(1);
    }
  }
  const trimTokens = tokens(trim);
  const isYear = (token) => /^(19|20)\d{2}$/.test(token);
  for (const pending of PENDING_TOKEN_LISTS) {
    if (pending.make !== makeKey) continue;
    /* A suffix glued on without a separator («OptraLS», «ASX2024»,
       «ContinentalGT») is the same held model as the spaced spelling. */
    const joined = modelTokens.join('');
    const pendingJoined = pending.model.join('');
    if (joined.length > pendingJoined.length && joined.startsWith(pendingJoined)) return true;
    if (modelTokens.length <= pending.model.length) continue;
    if (!pending.model.every((token, i) => modelTokens[i] === token)) continue;
    /* Any suffix after a held model holds, whatever the stated trim says:
       «Optra LS» with trim LT, «Optra Magnum» and the body variant «Optra
       Sedan» are the held model until the live-595 export resolves it.
       Releasing a genuinely distinct sub-model needs a reviewer-approved
       exception, not a suffix-length or trim-match guess. */
    void trimTokens;
    void isYear;
    return true;
  }
  return false;
}
