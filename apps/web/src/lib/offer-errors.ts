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
];

export function offerErrorKey(detail: string): string {
  for (const [pattern, key] of PATTERNS) if (pattern.test(detail)) return key;
  return 'generic';
}
