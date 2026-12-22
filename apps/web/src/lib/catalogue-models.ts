/**
 * The real catalogue cars the studio offers, in the order the panel lists them.
 *
 * Every entry was verified from its GLB header before it was added (world bounding box
 * car-shaped, Y-up, three LODs present). Labels are the manufacturers' own model names,
 * which are proper nouns and read the same in both locales.
 */
export const CATALOGUE_MODELS = [
  { id: 'hyundai_tucson_new', label: 'Hyundai Tucson' },
  { id: 'kia_sorento_new', label: 'Kia Sorento' },
  { id: 'kia_soul_single', label: 'Kia Soul' },
  { id: 'bmw_x5_single', label: 'BMW X5' },
  { id: 'bmw_x6_new', label: 'BMW X6' },
  { id: 'byd_seal_single', label: 'BYD Seal' },
  { id: 'chevrolet_silverado_old', label: 'Chevrolet Silverado' },
  { id: 'cupra_formentor_single', label: 'Cupra Formentor' },
  { id: 'ferrari_488_gtb_single', label: 'Ferrari 488 GTB' },
  { id: 'jeep_cherokee_new', label: 'Jeep Cherokee' },
  { id: 'jeep_wrangler_old', label: 'Jeep Wrangler' },
] as const;

export type CatalogueModelId = (typeof CATALOGUE_MODELS)[number]['id'];

export function catalogueLabel(id: string): string | undefined {
  return CATALOGUE_MODELS.find((m) => m.id === id)?.label;
}
