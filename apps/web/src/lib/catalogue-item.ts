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
  market: string;
  segment?: string | null;
  fuelType?: string | null;
  transmission?: string | null;
  priceValue?: number | null;
  image?: string | null;
  photo?: CarPhotoInfo | null;
  /** True when the picture is an illustration made for this project, not a photograph. */
  illustrative?: boolean;
  powerHp: number | null;
  torqueNm: number | null;
  displacementCc: number | null;
  zeroToHundred?: number | null;
  price?: { text: string; muted: boolean } | null;
  /* Read on the compare board only. */
  cylinders?: number | null;
  wheelbaseMm?: number | null;
  lengthMm?: number | null;
  widthMm?: number | null;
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
    market: v.market,
    segment: null,
    fuelType: v.fuelType ?? null,
    transmission: v.transmissionType ?? null,
    priceValue: v.priceAmount ?? null,
    image: v.imageKey ?? null,
    photo: carPhoto(v.imageKey ?? null, display),
    illustrative: v.imageIllustrative === true,
    powerHp: v.powerHp ?? null,
    torqueNm: v.torqueNm ?? null,
    displacementCc: v.displacementCc ?? null,
    zeroToHundred: v.acceleration0To100 ?? null,
    /* The market's own figure with its own currency, or the words the record
       actually carries. Never converted, never a bare number. */
    price:
      v.priceType === 'price_on_request'
        ? { text: 'price_on_request', muted: true }
        : (v.priceType === 'starting_price' || v.priceType === 'list_price') &&
            v.priceAmount != null &&
            v.priceCurrency
          ? {
              text: `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(v.priceAmount)} ${v.priceCurrency}`,
              muted: false,
            }
          : null,
  };
}
