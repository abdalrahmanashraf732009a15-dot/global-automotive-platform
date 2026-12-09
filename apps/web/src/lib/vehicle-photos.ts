/**
 * The photographs the site shows for a car.
 *
 * Every image here is an illustrative render generated with the image tool, not
 * official manufacturer photography: the project holds no licensed car
 * photographs, and the owner's decision on 2026-12-09 was to generate them in one
 * consistent studio style rather than borrow them from a source.
 *
 * `public/images/vehicles/ai/manifest.json` records each file's vehicle id, the
 * prompt that produced it and its size, so any of them can be regenerated.
 * `docs/design/VISION-VEHICLE-IMAGE-PIPELINE.md` records how to add one for a
 * car that arrives without a photograph.
 *
 * A car with no entry falls through to the branded missing-photo panel. Nothing
 * here invents a photograph for a car it does not have one for.
 */

export type VehiclePhotoInfo = {
  src: string;
  /** A plain description of what the picture shows: make, model, colour, body style. */
  alt: string;
  /** Set when the crop needs to favour one side of the frame. */
  objectPosition?: string;
  /** The file's own pixel size, so the slot reserves the right box before it loads. */
  width: number;
  height: number;
};

const DIR = '/images/vehicles/ai';
const W = 1400;
const H = 788;

const PHOTOS: Record<string, VehiclePhotoInfo> = {
  // Toyota GR86 2022 — blue two-door coupe.
  '060ed78d-b4e8-59e7-a0ab-ec2f7933796d': {
    src: `${DIR}/toyota-gr86-2022-060ed78d.jpg`,
    alt: 'صورة توضيحية لسيارة تويوتا GR86 موديل 2022 زرقاء ببابين، بزاوية أمامية جانبية',
    objectPosition: 'center 58%',
    width: W,
    height: H,
  },
  // Honda Civic Type R 2023 — white five-door hatchback.
  '15292564-82b6-50e4-af37-437f66e71e8b': {
    src: `${DIR}/honda-civic-type-r-2023-15292564.jpg`,
    alt: 'صورة توضيحية لسيارة هوندا سيفيك Type R موديل 2023 بيضاء بخمسة أبواب، بزاوية أمامية جانبية',
    objectPosition: 'center 56%',
    width: W,
    height: H,
  },
  // Mazda MX-5 Miata 2024 — red two-seat roadster with the soft top closed.
  '7d606552-e81b-58d8-a3a6-e6b38815629d': {
    src: `${DIR}/mazda-mx5-2024-7d606552.jpg`,
    alt: 'صورة توضيحية لسيارة مازدا MX-5 موديل 2024 حمراء بمقعدين وسقف قماشي مقفول، بزاوية أمامية جانبية',
    objectPosition: 'center 56%',
    width: W,
    height: H,
  },
  // Ford Mustang GT 2024 — red two-door fastback.
  '173c0245-b61c-5ba3-aec1-ed3307eb0e65': {
    src: `${DIR}/ford-mustang-gt-2024-173c0245.jpg`,
    alt: 'صورة توضيحية لسيارة فورد موستنج GT موديل 2024 حمراء ببابين، بزاوية أمامية جانبية',
    objectPosition: 'center 58%',
    width: W,
    height: H,
  },
  // Honda CR-V 2024 — white compact SUV.
  '764c1267-0549-530d-a774-c29bac0ff996': {
    src: `${DIR}/honda-crv-2024-764c1267.jpg`,
    alt: 'صورة توضيحية لسيارة هوندا CR-V موديل 2024 بيضاء بخمسة أبواب، بزاوية أمامية جانبية',
    objectPosition: 'center 55%',
    width: W,
    height: H,
  },
};

export function vehiclePhoto(id: string): VehiclePhotoInfo | null {
  return PHOTOS[id] ?? null;
}
