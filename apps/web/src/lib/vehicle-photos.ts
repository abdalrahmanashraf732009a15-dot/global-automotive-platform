/**
 * The photographs the site shows for a car.
 *
 * Every image here is an illustrative render generated with the image tool, not
 * official manufacturer photography: the project holds no licensed car
 * photographs, and the owner's decision on 2026-12-09 was to generate them in one
 * consistent studio style rather than borrow them from a source.
 *
 * `public/images/vehicles/ai/manifest.json` records each file's vehicle, the
 * prompt that produced it and its size, so any of them can be regenerated.
 * `docs/design/VISION-VEHICLE-IMAGE-PIPELINE.md` records how to add one for a
 * car that arrives without a photograph.
 *
 * The key is the car's own identity (make, model, model year), never its row id.
 * The database mints ids with gen_random_uuid(), so a reseed gives every car a
 * new id: a map keyed by id lost every photograph on the first reseed, and every
 * card fell back to the missing-photo panel. Make, model and year are what the
 * catalogue, the car page and the market rows all carry, and they survive a
 * reseed unchanged.
 *
 * A car with no entry falls through to the branded missing-photo panel. Nothing
 * here invents a photograph for a car it does not have one for.
 */

import { ASSET_VEHICLE_RENDERS, isDisplayed, type DisplayState } from './image-display';

export type VehiclePhotoInfo = {
  src: string;
  /** The same picture at 840 and 1680 px, for the browser to choose from. */
  srcSet: string;
  /** A plain description of what the picture shows: make, model, colour, body style. */
  alt: string;
  /** Set when the crop needs to favour one side of the frame. */
  objectPosition?: string;
  /** The file's own pixel size, so the slot reserves the right box before it loads. */
  width: number;
  height: number;
};

/** What a photo is looked up by: the car itself, not the row that holds it. A
 *  record that states no model year has no key to look up, so it resolves to no
 *  photograph rather than to another car's picture. */
export type VehicleIdentity = { make: string; model: string; year: number | null };

/* The 840 px derivatives written by tools/images/make-derivatives.py, not the
   1,400 px sources: a card draws this picture about 300 px wide and the car page
   about 420 px, and the source was 116 kB against the derivative's 45 kB. The
   source stays in the repository untouched, and `manifest.json` still describes it. */
const DIR = '/images/vehicles/ai/840';
/** The licence record these renders sit under (docs/licenses/images.json). */
export const VEHICLE_PHOTO_ASSET = ASSET_VEHICLE_RENDERS;
const W = 840;
const H = 473;

/** `Civic Type R` and `civic type r` are the same car, so the key folds both. */
function keyOf(v: VehicleIdentity): string {
  const part = (s: string) =>
    s
      .normalize('NFKD')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  return `${part(v.make)}/${part(v.model)}/${v.year}`;
}

type PhotoSource = Omit<VehiclePhotoInfo, 'srcSet'>;

const PHOTOS: Record<string, PhotoSource> = {
  // Toyota GR86 2022 — blue two-door coupe.
  'toyota/gr86/2022': {
    src: `${DIR}/toyota-gr86-2022-060ed78d.jpg`,
    alt: 'صورة توضيحية لسيارة تويوتا GR86 موديل 2022 زرقاء ببابين، بزاوية أمامية جانبية',
    objectPosition: 'center 58%',
    width: W,
    height: H,
  },
  // Honda Civic Type R 2023 — white five-door hatchback.
  'honda/civic-type-r/2023': {
    src: `${DIR}/honda-civic-type-r-2023-15292564.jpg`,
    alt: 'صورة توضيحية لسيارة هوندا سيفيك Type R موديل 2023 بيضاء بخمسة أبواب، بزاوية أمامية جانبية',
    objectPosition: 'center 56%',
    width: W,
    height: H,
  },
  // Mazda MX-5 Miata 2024 — red two-seat roadster with the soft top closed.
  'mazda/mx-5-miata/2024': {
    src: `${DIR}/mazda-mx5-2024-7d606552.jpg`,
    alt: 'صورة توضيحية لسيارة مازدا MX-5 موديل 2024 حمراء بمقعدين وسقف قماشي مغلق، بزاوية أمامية جانبية',
    objectPosition: 'center 55%',
    width: W,
    height: H,
  },
  // Ford Mustang GT 2024 — red fastback coupe.
  'ford/mustang/2024': {
    src: `${DIR}/ford-mustang-gt-2024-173c0245.jpg`,
    alt: 'صورة توضيحية لسيارة فورد موستنج GT موديل 2024 حمراء ببابين، بزاوية أمامية جانبية',
    objectPosition: 'center 58%',
    width: W,
    height: H,
  },
  // Honda CR-V 2024 — white compact SUV.
  'honda/cr-v/2024': {
    src: `${DIR}/honda-crv-2024-764c1267.jpg`,
    alt: 'صورة توضيحية لسيارة هوندا CR-V موديل 2024 بيضاء بخمسة أبواب، بزاوية أمامية جانبية',
    objectPosition: 'center 55%',
    width: W,
    height: H,
  },
};

/* Every entry gets its two-step srcset from its own 840 path, so the pairs cannot
   drift apart: the 1680 file always sits beside the 840 one. */
const PHOTOS_WITH_SRCSET: Record<string, VehiclePhotoInfo> = Object.fromEntries(
  Object.entries(PHOTOS).map(([key, photo]) => [
    key,
    { ...photo, srcSet: `${photo.src} 840w, ${photo.src.replace('/840/', '/1680/')} 1680w` },
  ]),
);

/**
 * The photograph for a car, or null when it has none (never another car's).
 *
 * The map still holds the file each car was drawn with, so the record stays
 * readable, but a picture is returned only while its licence record is
 * `displayed` (order 018). Today that is no car: the renders have no licence
 * text, so every card draws its own placeholder.
 */
export function vehiclePhoto(
  v: VehicleIdentity | null | undefined,
  display: DisplayState | null | undefined,
): VehiclePhotoInfo | null {
  if (!v || !v.make || !v.model || !v.year) return null;
  if (!isDisplayed(display, VEHICLE_PHOTO_ASSET)) return null;
  return PHOTOS_WITH_SRCSET[keyOf(v)] ?? null;
}

/** Every photograph the site ships, for the guard test that checks the files exist. */
export function allVehiclePhotos(): { key: string; photo: VehiclePhotoInfo }[] {
  return Object.entries(PHOTOS_WITH_SRCSET).map(([key, photo]) => ({ key, photo }));
}
