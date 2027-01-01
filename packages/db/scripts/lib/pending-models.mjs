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

/** True when (make, model) is one of the held ten, however spelled. */
export function isPendingModel(make, model) {
  return PENDING_KEYS.has(identityKey(make, model));
}
