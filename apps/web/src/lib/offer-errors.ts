/* The API names offer refusals in English detail strings. Rendering them
   raw in the Arabic UI leaks untranslated text; map every known refusal
   to a partsMarket.offerErrors key and let unknown ones fall back to the
   generic translated message instead of the raw string. */
const PATTERNS: [RegExp, string][] = [
  [/positive quantity/, 'quantity'],
  [/positive price/, 'price'],
  [/at least 3 photos/, 'photos'],
  [/a full photo is required/, 'photoFull'],
  [/a label photo is required/, 'photoLabel'],
  [/a mounting photo is required/, 'photoMounting'],
  [/defect photo/, 'photoDefect'],
  [/same photo cannot/, 'photoDuplicate'],
  [/market name is required/, 'marketName'],
  [/manufacturer is required/, 'manufacturer'],
  [/part model or a number/, 'modelOrNumber'],
  [/at least one number/, 'numberRequired'],
  [/unknown part type/, 'partType'],
  [/at least one car fitment/, 'fitment'],
  [/mounting position is required/, 'mounting'],
  [/contradicts/, 'mountingContradiction'],
  [/year range is reversed/, 'yearRange'],
  [/city \/ pickup/, 'city'],
  [/contact phone/, 'phone'],
  [/guided field|unknown guided/, 'guidedField'],
  [/is too long/, 'tooLong'],
  [/must contain a letter or digit/, 'numberShape'],
  [/suspended or banned|SELLER_PENALIZED|DEALER_SUSPENDED/, 'sellerPenalized'],
  [/dealer is not approved/, 'dealerNotApproved'],
  [/offer changed|expired before|OFFER_CHANGED/, 'offerChanged'],
];

export function offerErrorKey(detail: string): string {
  for (const [pattern, key] of PATTERNS) if (pattern.test(detail)) return key;
  return 'generic';
}

/**
 * The refusal strings an API error body carries. Details (incomplete
 * offer, validation) arrive as an array; a plain refusal (reversed year
 * range, penalised seller) arrives as code/message with no details —
 * reading only the array dropped the reason and the form blamed sign-in
 * and photos instead. A 401 keeps the sign-in message: its reason really
 * is the session.
 */
export function offerRefusalDetails(body: unknown): { reasons: string[]; incomplete: boolean } {
  if (!body || typeof body !== 'object') return { reasons: [], incomplete: false };
  const record = body as Record<string, unknown>;
  const details = Array.isArray(record.details)
    ? record.details.filter((d): d is string => typeof d === 'string')
    : [];
  if (details.length) return { reasons: details, incomplete: true };
  if (record.statusCode === 401) return { reasons: [], incomplete: false };
  const named = [record.message, record.code].filter(
    (value): value is string => typeof value === 'string' && value.trim() !== '',
  );
  return { reasons: named.length ? [named.join(' ')] : [], incomplete: false };
}
