import { readdirSync, readFileSync } from 'node:fs';
import { ASSET_CARS, isDisplayed, type DisplayState } from './image-display';
import { basename, extname, join } from 'node:path';

/**
 * The catalogue photographs, resolved in one place.
 *
 * A row's `image` field is a logical key, not a promise that the file sits at
 * exactly that path: the pipeline writes `car-<row id>-<hash>.jpg`, so the file
 * on disk carries a suffix the row does not. Resolution is therefore
 *
 *   1. the exact basename, when it is there;
 *   2. otherwise the same stem with any `-<8 hex>` suffix, i.e. `car-<id>-*.jpg`;
 *   3. otherwise no photo at all, which the card draws as the neutral placeholder
 *      tile rather than a broken image.
 *
 * Nothing here invents a picture: a car with no file gets null, and the caller
 * renders the placeholder at the slot's own size with the name and chips intact.
 *
 * Dimensions come from the file's own JPEG header, so the slot reserves the real
 * box before the image loads. The renders in this batch are not all one size.
 */

export type CarPhotoInfo = {
  /** The asset record this picture belongs to, so a slot can ask the display
   *  state about the picture it was handed rather than about a constant. */
  assetId: typeof CAR_PHOTO_ASSET;
  src: string;
  /** The same picture at 840 and 1680 px, for the browser to choose from. */
  srcSet: string;
  width: number;
  height: number;
  /** Empty on purpose: the caller passes the localised description as `alt`. */
  alt: string;
};

const DIR = join(process.cwd(), 'public', 'cars');
/** The licence record these pictures sit under (docs/licenses/images.json). */
export const CAR_PHOTO_ASSET = ASSET_CARS;
const HASH = /-[0-9a-f]{8}$/;

type Index = { exact: Map<string, string>; byStem: Map<string, string> };

let cache: Index | null = null;

function stemOf(file: string): string {
  return basename(file, extname(file)).replace(HASH, '');
}

function index(): Index {
  if (cache) return cache;
  let files: string[] = [];
  try {
    files = readdirSync(DIR);
  } catch {
    files = [];
  }
  const exact = new Map<string, string>();
  const byStem = new Map<string, string>();
  for (const file of files) {
    if (!/\.(jpe?g|png|webp|avif)$/i.test(file)) continue;
    exact.set(file, file);
    /* Two rows of the same car (a comfort and a luxury trim) resolve to the same
       file; the first name in order wins so the choice is stable across builds. */
    const stem = stemOf(file);
    const held = byStem.get(stem);
    if (!held || file < held) byStem.set(stem, file);
  }
  cache = { exact, byStem };
  return cache;
}

/** The picture file for a row's logical image key, or null when none is on disk. */
export function photoFile(image: string | null | undefined): string | null {
  if (!image) return null;
  const file = basename(image);
  const idx = index();
  const direct = idx.exact.get(file);
  if (direct) return direct;
  const stem = stemOf(file);
  const held = idx.byStem.get(stem);
  if (held) return held;
  /* A file whose suffix is not eight hex characters still belongs to the stem. */
  const ext = extname(file).toLowerCase();
  const loose = [...idx.exact.keys()]
    .filter((f) => f.startsWith(`${stem}-`) && extname(f).toLowerCase() === ext)
    .sort()[0];
  return loose ?? null;
}

/** Read a JPEG's pixel size from its own header; null when it cannot be read. */
function jpegSize(path: string): { width: number; height: number } | null {
  let buf: Buffer;
  try {
    buf = readFileSync(path);
  } catch {
    return null;
  }
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) {
      i += 1;
      continue;
    }
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    /* SOF0..SOF15, skipping DHT (0xc4), JPG (0xc8) and DAC (0xcc). */
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  return null;
}

/**
 * The photograph for a row, or null when the row has no picture on disk or the
 * picture's licence record is not `displayed` (order 018: the 54 catalogue
 * pictures have no recorded source, so none of them is shown).
 */
export function carPhoto(
  image: string | null | undefined,
  display: DisplayState | null | undefined,
): CarPhotoInfo | null {
  if (!isDisplayed(display, CAR_PHOTO_ASSET)) return null;
  const file = photoFile(image);
  if (!file) return null;
  const size = jpegSize(join(DIR, file));
  return {
    assetId: CAR_PHOTO_ASSET,
    /* The 840 px derivative, not the source: the gallery draws this picture about
       420 px wide on a phone and 880 px on the widest layout, and the sources are
       1,400-1,700 px and 200 kB. The derivative is written by
       tools/images/make-840.py; the source stays in the repository untouched. */
    src: `/cars/840/${file}`,
    srcSet: `/cars/840/${file} 840w, /cars/1680/${file} 1680w`,
    width: size?.width ?? 1536,
    height: size?.height ?? 1024,
    alt: '',
  };
}

/** Which rows have a picture and which do not, for the build-time count. */
export function photoCoverage(
  rows: { id: string; image?: string | null }[],
  display: DisplayState | null | undefined,
): {
  resolved: string[];
  missed: string[];
} {
  const resolved: string[] = [];
  const missed: string[] = [];
  /* A withheld picture counts as missed: the count is what the pages show. */
  if (!isDisplayed(display, CAR_PHOTO_ASSET)) return { resolved, missed: rows.map((r) => r.id) };
  for (const row of rows) {
    if (photoFile(row.image)) resolved.push(row.id);
    else missed.push(row.id);
  }
  return { resolved, missed };
}
