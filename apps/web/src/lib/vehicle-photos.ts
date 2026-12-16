/**
 * The photographs the site shows for a car.
 *
 * Since order 058 WP59 (2026-12-16) every picture here is a real photograph of
 * the car, from a source the order names, with its licence and its author on
 * record: Wikimedia Commons CC0 or CC-BY, a dealer's own photograph under written
 * permission, or Pexels/Unsplash on an exact match. There are no generated
 * pictures any more — the owner's decision was that a picture is real or there is
 * no picture — so a car without one gets the branded missing-photo panel rather
 * than a render standing in for it.
 *
 * The data is `apps/web/src/data/vehicle-photos.json`, written by
 * `scripts/images/real-image-pipeline.ts`. This module is the rule, not the data:
 * it looks a car up by its own identity, asks the display state about the asset
 * record behind the picture, and returns the picture only when the record allows
 * it. The database is the source of truth for that decision (`media_assets`,
 * read by `image-display-db.ts`); a file that exists but has no displayed record
 * is not shown.
 *
 * The key is the car's own identity (make, model, model year), never its row id.
 * The database mints ids with gen_random_uuid(), so a reseed gives every car a
 * new id: a map keyed by id lost every photograph on the first reseed, and every
 * card fell back to the missing-photo panel. Make, model and year are what the
 * catalogue, the car page and the market rows all carry, and they survive a
 * reseed unchanged.
 *
 * A CC-BY photograph obliges the page to credit its author. The credit is carried
 * on the record and returned here as `credit`; `VehiclePhoto` renders it with the
 * link to the source, which is what the licence asks for. A CC0 or Pexels picture
 * carries no such obligation, so it has no credit line — the author is still
 * recorded, it is simply not required on the page.
 */

import { VEHICLE_PHOTOS, type StoredVehiclePhoto } from '../data/vehicle-photos';
import { isDisplayed, type DisplayState } from './image-display';

export type VehiclePhotoInfo = {
  /** The asset record the picture belongs to: what the display state is asked about. */
  assetId: string;
  src: string;
  /** The same picture at 840 and 1680 px, for the browser to choose from. */
  srcSet: string;
  /** Empty on purpose: the slot's description is written in the visitor's
   *  language by the page that renders it (year, make and model come from the
   *  record itself), so no Arabic sentence is fixed here for an English page to
   *  inherit. */
  alt: string;
  /** The file's own pixel size, so the slot reserves the right box before it loads. */
  width: number;
  height: number;
  /** Set when the crop needs to favour one side of the frame. */
  objectPosition?: string;
  /** The credit line the licence requires, with the source page, or null. */
  credit: string | null;
  /** Where the credit links to: the file's own page at the source. */
  creditUrl: string | null;
};

/** What a photo is looked up by: the car itself, not the row that holds it. A
 *  record that states no model year has no key to look up, so it resolves to no
 *  photograph rather than to another car's picture. */
export type VehicleIdentity = { make: string; model: string; year: number | null };

const STORED: StoredVehiclePhoto[] = VEHICLE_PHOTOS;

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

const BY_KEY = new Map(STORED.map((photo) => [photo.key, photo]));

/**
 * The photograph for a car, or null when it has none (never another car's).
 *
 * A picture is returned only while its asset record is `displayed` (order 018).
 * Until the owner approves a photograph, every card draws its own placeholder.
 */
export function vehiclePhoto(
  v: VehicleIdentity | null | undefined,
  display: DisplayState | null | undefined,
): VehiclePhotoInfo | null {
  if (!v || !v.make || !v.model || !v.year) return null;
  const stored = BY_KEY.get(keyOf(v));
  if (!stored) return null;
  if (!isDisplayed(display, stored.assetId)) return null;
  return {
    assetId: stored.assetId,
    src: stored.src,
    srcSet: stored.srcSet,
    alt: '',
    width: stored.width,
    height: stored.height,
    credit:
      stored.attributionRequired && stored.attribution
        ? `${stored.attribution} / ${stored.licence}`
        : null,
    creditUrl: stored.attributionRequired ? stored.sourceUrl : null,
  };
}

/** Every photograph the site holds a record for, for the guard test that checks
 *  the files exist at the size the record declares. */
export function allVehiclePhotos(): { key: string; photo: VehiclePhotoInfo }[] {
  return STORED.map((stored) => ({
    key: stored.key,
    photo: {
      assetId: stored.assetId,
      src: stored.src,
      srcSet: stored.srcSet,
      alt: '',
      width: stored.width,
      height: stored.height,
      credit:
        stored.attributionRequired && stored.attribution
          ? `${stored.attribution} / ${stored.licence}`
          : null,
      creditUrl: stored.attributionRequired ? stored.sourceUrl : null,
    },
  }));
}
