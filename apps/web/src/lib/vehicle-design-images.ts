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

export const designVehicleImages: DesignVehicleImage[] = [
  {
    id: 'hero-blue-car',
    src: '/images/vehicles/design-reference/home-hero-car.png',
    alt: '',
    sourcePage: 1,
    slot: 'home hero stage',
    width: 355,
    height: 158,
  },
  {
    id: 'vehicle-details-main',
    src: '/images/vehicles/design-reference/car-gallery-main.png',
    alt: '',
    sourcePage: 5,
    slot: 'car page gallery (design reference, not a catalogue car)',
    width: 445,
    height: 176,
  },
  {
    id: 'vehicle-card-01',
    src: '/images/vehicles/design-reference/cars-aero-gt-ev.png',
    alt: '',
    sourcePage: 2,
    slot: 'explore grid, first card in the design',
    width: 163,
    height: 106,
  },
  {
    id: 'vehicle-card-02',
    src: '/images/vehicles/design-reference/cars-apex-horizon.png',
    alt: '',
    sourcePage: 2,
    slot: 'explore grid, second card in the design',
    width: 162,
    height: 106,
  },
  {
    id: 'vehicle-card-03',
    src: '/images/vehicles/design-reference/cars-stryker-s9.png',
    alt: '',
    sourcePage: 2,
    slot: 'explore grid, third card in the design',
    width: 159,
    height: 92,
  },
  {
    id: 'vehicle-card-04',
    src: '/images/vehicles/design-reference/cars-zenith-e-series.png',
    alt: '',
    sourcePage: 2,
    slot: 'explore grid, fourth card in the design',
    width: 163,
    height: 107,
  },
  {
    id: 'vehicle-card-05',
    src: '/images/vehicles/design-reference/cars-veloce-r8.png',
    alt: '',
    sourcePage: 2,
    slot: 'explore grid, fifth card in the design',
    width: 162,
    height: 107,
  },
  {
    id: 'vehicle-card-06',
    src: '/images/vehicles/design-reference/cars-titan-x-suv.png',
    alt: '',
    sourcePage: 2,
    slot: 'explore grid, sixth card in the design',
    width: 159,
    height: 107,
  },
  {
    id: 'featured-card-01',
    src: '/images/vehicles/design-reference/card-aero-gt-ev.png',
    alt: '',
    sourcePage: 1,
    slot: 'home featured vehicles, first card',
    width: 136,
    height: 79,
  },
  {
    id: 'featured-card-02',
    src: '/images/vehicles/design-reference/card-apex-horizon.png',
    alt: '',
    sourcePage: 1,
    slot: 'home featured vehicles, second card',
    width: 139,
    height: 79,
  },
  {
    id: 'featured-card-03',
    src: '/images/vehicles/design-reference/card-stryker-s9.png',
    alt: '',
    sourcePage: 1,
    slot: 'home featured vehicles, third card',
    width: 130,
    height: 79,
  },
  {
    id: 'featured-card-04',
    src: '/images/vehicles/design-reference/card-zenith-e-series.png',
    alt: '',
    sourcePage: 1,
    slot: 'home featured vehicles, fourth card',
    width: 118,
    height: 79,
  },
  {
    id: 'car-gallery-thumb-01',
    src: '/images/vehicles/design-reference/car-gallery-thumb-1.png',
    alt: '',
    sourcePage: 5,
    slot: 'car page gallery thumbnail strip',
    width: 67,
    height: 32,
  },
];

export function getDesignVehicleImage(id: string): DesignVehicleImage | undefined {
  return designVehicleImages.find((image) => image.id === id);
}
