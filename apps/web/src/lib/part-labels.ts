/**
 * The one place a part or a category gets its label.
 *
 * Two different naming problems live here because they are solved the same way -
 * a stored English string that maps to a message key, with the stored string as
 * the fallback:
 *
 * - **Generic part names.** The catalogue keeps a description and a trade
 *   designation in one field (`products.name` reads "Air filter element" for MANN
 *   and "NGK B6HS" for NGK). Only descriptions are listed here, by their exact
 *   stored English text; anything not listed is printed exactly as stored, because
 *   splitting an arbitrary string into "descriptive words" and "trade words" would
 *   be guessing. A new feed phrase appears untranslated until it is added, which is
 *   visible rather than silent.
 * - **Category names.** Codes are normalised before lookup (`LIGHT_BULB` and
 *   `light-bulb` are the same category), so a code stored in either convention gets
 *   one label. A code with no entry falls back to the name the API sends.
 *
 * Both maps point at `apps/web/messages/*.json` under `parts.generic.*` and
 * `parts.categoryNames.*`; adding a category means adding its key here and the
 * string in both locales.
 */

export const GENERIC_PART_NAMES: Record<string, string> = {
  'Air filter element': 'generic.airFilterElement',
  'Biofunctional cabin air filter': 'generic.biofunctionalCabinFilter',
  'Crankcase ventilation filter element': 'generic.crankcaseVentilationFilter',
  'Fuel filter element': 'generic.fuelFilterElement',
  'Metal-free fuel filter element': 'generic.metalFreeFuelFilter',
  'Spin-on fuel filter / fuel line filter': 'generic.spinOnFuelFilter',
  'Bypass oil filter element': 'generic.bypassOilFilter',
  'Metal-free oil filter element': 'generic.metalFreeOilFilter',
  'Gasket for filter housing': 'generic.gasketForFilterHousing',
  'Motorcycle spin-on oil filter': 'generic.motorcycleSpinOnOilFilter',
  'Oil centrifuge rotor': 'generic.oilCentrifugeRotor',
  'High Performance sport brake pad, front axle': 'generic.sportBrakePadFront',
  'High Performance sport brake pad, rear axle': 'generic.sportBrakePadRear',
  'Brake disc': 'generic.brakeDisc',
  'Lambda (O2) sensor': 'generic.lambdaSensor',
};

/** Every category code the catalogue publishes, in its normalised form. */
export const CATEGORY_CODES = [
  'air-filter',
  'battery',
  'brake-disc',
  'brake-pad',
  'cabin-filter',
  'crankcase-vent-filter',
  'fuel-filter',
  'lambda-sensor',
  'light-bulb',
  'mounting-kit',
  'oil-filter',
  'other-filter',
  'protection-kit',
  'shock-absorber',
  'spark-plug',
  'wiper-blade',
] as const;

/** A stored category code as the label map spells it. */
export function normaliseCategoryCode(code: string): string {
  return code.trim().toLowerCase().replace(/_/g, '-');
}

/** The message key for a stored part name, or null when it is a trade name. */
export function genericNameKey(name: string): string | null {
  return GENERIC_PART_NAMES[name.trim()] ?? null;
}

/** The message key for a stored category code, or null when it has no label yet. */
export function categoryNameKey(code: string): string | null {
  const key = normaliseCategoryCode(code);
  return (CATEGORY_CODES as readonly string[]).includes(key) ? `categoryNames.${key}` : null;
}
