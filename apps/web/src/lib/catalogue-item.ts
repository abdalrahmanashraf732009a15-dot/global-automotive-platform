import type { VehicleSummary } from '@/lib/api';
import { carPhoto, type CarPhotoInfo } from '@/lib/car-photos';
import type { DisplayState } from '@/lib/image-display';

/** A catalogue row as the cards print it: one shape for the catalogue grid, the
 *  advanced search and anything else that draws a car from GET /vehicles.
 *
 *  Every figure is nullable because every figure is nullable in the record. A
 *  null is passed through as null and the card draws its dash: nothing here
 *  fills in a year, a power figure or a price the record does not carry.
 */
export type CatalogueItem = {
  id: string;
  make: string;
  model: string;
  /* Both nullable in the schema (migration 0007): a record that states no model
     year, or names no trim, is still a catalogue row. The card prints the site's
     dash where the year would go and never fills in a year of its own. */
  trim: string | null;
  year: number | null;
  bodyStyle: string | null;
  segment?: string | null;
  fuelType?: string | null;
  electrification?: string | null;
  bodySubtype?: string | null;
  transmission?: string | null;
  image?: string | null;
  photo?: CarPhotoInfo | null;
  /** True when the picture is an illustration made for this project, not a photograph. */
  illustrative?: boolean;
  powerHp: number | null;
  torqueNm: number | null;
  displacementCc: number | null;
  zeroToHundred?: number | null;
  /* Read on the compare board only: every figure the list answer carries,
     so a comparison is not thinner than the cars' own pages. */
  engineName?: string | null;
  powerKw?: number | null;
  transmissionGears?: number | null;
  drivetrain?: string | null;
  seats?: number | null;
  doors?: number | null;
  topSpeedKmh?: number | null;
  cylinders?: number | null;
  wheelbaseMm?: number | null;
  lengthMm?: number | null;
  widthMm?: number | null;
  widthBodyMm?: number | null;
  widthWithMirrorsMm?: number | null;
  heightMm?: number | null;
};

/** One row of GET /vehicles as a card. The photo is resolved here, on the server:
 *  the resolver reads the file headers, which a client component cannot do. */
export function toCatalogueItem(v: VehicleSummary, display: DisplayState): CatalogueItem {
  return {
    id: v.id,
    make: v.make,
    model: v.model,
    trim: v.trim,
    year: v.year,
    bodyStyle: v.bodyStyle,
    /* The record's own classification (0041 fills it, the API returns it). The
       catalogue grid's category tabs read it: with a hardcoded null the sports and
       luxury tabs matched nothing, which is the bug order 062's follow-up named. */
    segment: v.segment ?? null,
    fuelType: v.fuelType ?? null,
    electrification: v.electrification ?? null,
    bodySubtype: v.bodySubtype ?? null,
    transmission: v.transmissionType ?? null,
    image: v.imageKey ?? null,
    photo: carPhoto(v.imageKey ?? null, display),
    illustrative: v.imageIllustrative === true,
    powerHp: v.powerHp ?? null,
    torqueNm: v.torqueNm ?? null,
    displacementCc: v.displacementCc ?? null,
    zeroToHundred: v.acceleration0To100 ?? null,
    /* The compare board's rows: the list answer carries these, and leaving
       them unmapped kept the cylinders and dimensions rows off the board
       for every car, however complete its record. */
    engineName: v.engineName ?? null,
    powerKw: v.powerKw ?? null,
    transmissionGears: v.transmissionGears ?? null,
    drivetrain: v.drivetrainName ?? null,
    seats: v.seats ?? null,
    doors: v.doors ?? null,
    topSpeedKmh: v.topSpeedKmh ?? null,
    cylinders: v.cylinders ?? null,
    lengthMm: v.lengthMm ?? null,
    widthMm: v.widthBodyMm ?? v.widthMm ?? null,
    widthBodyMm: v.widthBodyMm ?? null,
    widthWithMirrorsMm: v.widthWithMirrorsMm ?? null,
    heightMm: v.heightMm ?? null,
    wheelbaseMm: v.wheelbaseMm ?? null,
  };
}
