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

export type VehiclePhotoInfo = {
  src: string;
  /** A plain description of what the picture shows: make, model, colour, body style. */
  alt: string;
  /** Set when the crop needs to favour one side of the frame. */
  objectPosition?: string;
  /** The file's own pixel size, so the slot reserves the right box before it loads. */
  width: number;
  height: number;
  /** The same photograph at the widths a slot can use, in three formats. */
  variants?: PhotoVariants;
};

/** `srcset` strings for one photograph: the source file is the widest JPEG. */
export type PhotoVariants = { jpg: string; webp: string; avif: string };

/** What a photo is looked up by: the car itself, not the row that holds it. A
 *  record that states no model year has no key to look up, so it resolves to no
 *  photograph rather than to another car's picture. */
export type VehicleIdentity = { make: string; model: string; year: number | null };

const DIR = '/images/vehicles/ai';
const W = 1400;
const H = 788;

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

const PHOTOS: Record<string, VehiclePhotoInfo> = {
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

/** The photograph for a car, or null when it has none (never another car's). */
export function vehiclePhoto(v: VehicleIdentity | null | undefined): VehiclePhotoInfo | null {
  if (!v || !v.make || !v.model || !v.year) return null;
  return PHOTOS[keyOf(v)] ?? null;
}

/** Every photograph the site ships, for the guard test that checks the files exist. */
export function allVehiclePhotos(): { key: string; photo: VehiclePhotoInfo }[] {
  return Object.entries(PHOTOS).map(([key, photo]) => ({ key, photo }));
}

/**
 * The widths a photograph is rendered at, and the files that hold them.
 *
 * A card renders the picture at roughly a third of a phone's width and the car
 * page renders it at about the width of the content column, so the source file
 * (1400x788, 119 kB) was the only file a slot could download and it was four to
 * nine times the pixels the slot draws. The car page's photograph is the element
 * Lighthouse measures as LCP on that route, and it was fetching all of it.
 *
 * The smaller files sit in `w/` beside the source, generated from it: 480 and 960
 * wide in JPEG, WebP and AVIF, plus a 1400-wide WebP and AVIF. The source stays
 * the widest JPEG, so a browser without AVIF or WebP still gets a picture. Each
 * variant is the same photograph, not a re-crop: the format decision is the
 * owner's, taken on 2026-12-19 to serve these pictures in modern formats with a
 * JPEG fallback, and it replaces the earlier note that no picture is converted.
 */
function variantsOf(src: string): PhotoVariants {
  const base = src.replace(/\.jpg$/, '');
  const at = (w: number, ext: string) => `${DIR}/w/${base.slice(DIR.length + 1)}-${w}.${ext}`;
  return {
    jpg: `${at(480, 'jpg')} 480w, ${at(960, 'jpg')} 960w, ${src} 1400w`,
    webp: `${at(480, 'webp')} 480w, ${at(960, 'webp')} 960w, ${at(1400, 'webp')} 1400w`,
    avif: `${at(480, 'avif')} 480w, ${at(960, 'avif')} 960w, ${at(1400, 'avif')} 1400w`,
  };
}

for (const photo of Object.values(PHOTOS)) photo.variants = variantsOf(photo.src);
