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
  return `${makeTokens.join('')}/${modelTokens.join('')}`;
}

const PENDING_KEYS = new Set(PENDING_MODELS.map(([make, model]) => identityKey(make, model)));
const PENDING_TOKEN_LISTS = PENDING_MODELS.map(([make, model]) => ({
  make: tokens(make)
    .filter((token) => !CORPORATE.has(token))
    .join(''),
  model: tokens(model),
}));

/**
 * True when (make, model) is one of the held ten, however spelled. A trim
 * or model year folded into the model field («Optra LS», «ASX 2024») is the
 * same held model, not a distinct one: the model/trim split is spelling,
 * not identity, so the remainder being exactly the stated trim tokens
 * and/or a year token still holds. A single short suffix with no stated
 * trim («Continental GT») also holds: releasing a genuinely distinct
 * sub-model needs a reviewer-approved exception, not a silent pass.
 */
export function isPendingModel(make, model, trim) {
  if (PENDING_KEYS.has(identityKey(make, model))) return true;
  const makeKey = tokens(make)
    .filter((token) => !CORPORATE.has(token))
    .join('');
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
    if (modelTokens.length <= pending.model.length) continue;
    if (!pending.model.every((token, i) => modelTokens[i] === token)) continue;
    const rest = modelTokens.slice(pending.model.length);
    const restNoYear = rest.filter((token) => !isYear(token));
    if (restNoYear.length === 0) return true;
    if (
      trimTokens.length &&
      restNoYear.length === trimTokens.length &&
      trimTokens.every((token, i) => restNoYear[i] === token)
    ) {
      return true;
    }
    /* Without a stated trim to compare, a single short suffix token after
       a held model is treated as a folded trim, not a new model: holding
       is the fail-closed direction for the pending ten. */
    if (!trimTokens.length && restNoYear.length === 1 && restNoYear[0].length <= 4) return true;
  }
  return false;
}
