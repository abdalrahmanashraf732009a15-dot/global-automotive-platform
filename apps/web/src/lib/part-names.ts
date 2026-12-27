/**
 * Which part names are descriptions and which are trade designations.
 *
 * The catalogue stores both in one field, `products.name`: MANN-FILTER rows read
 * "Air filter element" and NGK rows read "NGK B6HS". The first is a generic
 * description of a kind of part and is translated; the second is the maker's own
 * designation and is never translated, transliterated or reordered.
 *
 * So the translation is a closed list, keyed by the exact stored English name. A
 * name that is not in this list is printed exactly as stored - which is the safe
 * default, because the alternative would be guessing which words inside an
 * arbitrary string are descriptive. If a future feed adds a new generic phrase, it
 * appears untranslated until someone adds it here, and that is visible rather than
 * silent.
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
};

/** The message key for a stored name, or null when it is a trade designation. */
export function genericNameKey(name: string): string | null {
  return GENERIC_PART_NAMES[name.trim()] ?? null;
}

/** A category code the parts filter can address: the API accepts a lowercase code
 *  only, and half the catalogue's codes are stored uppercase. */
export function filterableCategoryCode(code: string): string | null {
  const trimmed = code.trim();
  return trimmed === trimmed.toLowerCase() ? trimmed : null;
}
