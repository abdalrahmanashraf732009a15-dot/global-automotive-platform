/**
 * Design photographs extracted from the owner's reference PDF.
 *
 * The PDF is 12 pages, each a single 1344x756 image with no text layer, so every
 * crop below is at the highest resolution that exists. `sourcePage` is the PDF
 * page the crop came from; `slot` says where the design uses it.
 *
 * Owner decision (2026-12-09, 8:50 PM): these photographs live in the marketing
 * slots only — the hero and the section bands. The catalogue, the car page and
 * the compare board list real cars from the database, so they never borrow a
 * design car's photograph. A real car without a photograph of its own shows the
 * missing-photo panel instead.
 */
export type DesignVehicleImage = {
  id: string;
  src: string;
  alt: string;
  sourcePage: number;
  slot: string;
  width: number;
  height: number;
};

/* Deleted on 2026-12-14 (order 022): the 13 crops pointed at
   /images/vehicles/design-reference/, which was removed from the public directory
   because no page used it. The list stays, empty, so a caller that still asks for
   a design photograph gets nothing instead of a broken path; the history is in
   docs/licenses/images.json (record img-design-reference-crops). */
export const designVehicleImages: DesignVehicleImage[] = [];

export function getDesignVehicleImage(id: string): DesignVehicleImage | undefined {
  return designVehicleImages.find((image) => image.id === id);
}
