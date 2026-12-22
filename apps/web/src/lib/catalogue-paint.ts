/**
 * The material each catalogue car paints, read from its own GLB header.
 *
 * The fixtures this viewer was built on name their shell material "body"; these production
 * cars do not, and painting the wrong material leaves a car that ignores the swatches - or
 * worse, one whose tyres and exhaust change colour. So the target is a name per model
 * rather than a guess at load time.
 *
 * `confirmed: false` marks the models whose materials carry no readable name: there the
 * pick is the largest volume left after excluding glass, rubber, rims, exhaust, chrome,
 * lights and interior, and it still needs a look at the render before it counts.
 */
export const CATALOGUE_PAINT: Record<string, { materials: string[]; confirmed: boolean }> = {
  'bmw_x5_single': { materials: ['paint'], confirmed: true },
  'bmw_x6_new': { materials: ['paint_color'], confirmed: true },
  'byd_seal_single': { materials: ['phong1ao_carpaint'], confirmed: true },
  'cupra_formentor_single': { materials: ['carpaint'], confirmed: true },
  'ferrari_488_gtb_single': { materials: ['main_paint'], confirmed: true },
  'jeep_wrangler_old': { materials: ['jmat_carpaint_red1'], confirmed: true },
  'kia_sorento_new': { materials: ['template_carpaint.014'], confirmed: true },
  'kia_soul_single': { materials: ['paint_color'], confirmed: true },
  'nissan_qashqai_old': { materials: ['qcarpaint_red1'], confirmed: true },
  'peugeot_5008_single': { materials: ['carpaint'], confirmed: true },
  'porsche_panamera_old': { materials: ['panamera_paint'], confirmed: true },
  'renault_austral_single': { materials: ['carpaint'], confirmed: true },
  'seat_ibiza_single_a': { materials: ['body1'], confirmed: true },
  'toyota_camry_new': { materials: ['paint_color'], confirmed: true },
  'toyota_highlander_single': { materials: ['paint_color'], confirmed: true },
  'volkswagen_id_4_single': { materials: ['paint_color'], confirmed: true },
  'volkswagen_tiguan_single': { materials: ['paint_color'], confirmed: true },
  /* no readable name in the file - picked by volume after exclusion, not yet seen on screen */
  'chevrolet_silverado_old': { materials: ['meshpart6mtl'], confirmed: false },
  'hyundai_tucson_new': { materials: ['tucsonmi_1402060001_008'], confirmed: false },
  'jeep_cherokee_new': { materials: ['cherokeephong1sg1'], confirmed: false },
  'lamborghini_revuelto_single': { materials: ['emc50.020_0'], confirmed: false },
  'porsche_macan_single': { materials: ['macanmi_1363030001_008'], confirmed: false },
};

export function paintMaterialsFor(model: string): string[] | undefined {
  return CATALOGUE_PAINT[model]?.materials;
}
