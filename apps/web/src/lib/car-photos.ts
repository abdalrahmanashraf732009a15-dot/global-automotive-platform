import { readdirSync, readFileSync } from 'node:fs';
import { isDisplayed, type DisplayState } from './image-display';
import { basename, extname, join } from 'node:path';

/**
 * The catalogue photographs, resolved in one place.
 *
 * A row's `image` field is a logical key, not a promise that the file sits at
 * exactly that path: the pipeline may write `car-<row id>-<hash>.jpg` while the
 * row carries `car-<row id>.jpg`. Resolution is therefore
 *
 *   1. the exact basename, when it is there;
 *   2. for a key that does not itself carry the `-<8 hex>` suffix, the same stem
 *      when exactly one file on disk has it, i.e. `car-<id>-*.jpg`;
 *   3. otherwise no photo at all, which the card draws as the neutral placeholder
 *      tile rather than a broken image.
 *
 * The second step only ever answers with a file it can identify unambiguously.
 * The owner's catalogue keys are `image-<8 hex>.jpg`, so every one of them shares
 * the stem `image`: a stem lookup that took the first file in order handed a card
 * the picture of a different car, which is worse than a placeholder. A key that
 * already names its file therefore gets nothing when that file is missing, and a
 * stem that two or more files share resolves to nothing as well.
 *
 * Nothing here invents a picture: a car with no file gets null, and the caller
 * renders the placeholder at the slot's own size with the name and chips intact.
 *
 * Dimensions come from the file's own header (JPEG or WebP — the owner's
 * batches arrive as 2048x1152 WebP), so the slot reserves the real box
 * before the image loads. The renders in this batch are not all one size.
 */

export type CarPhotoInfo = {
  src: string;
  /** The same picture at 840 and 1680 px, for the browser to choose from. */
  srcSet: string;
  width: number;
  height: number;
  /** Empty on purpose: the caller passes the localised description as `alt`. */
  alt: string;
};

const DIR = join(process.cwd(), 'public', 'cars');
let assetMap: Record<string, string> | null = null;

/** The generated map, read once. A missing file leaves every picture unrecorded,
 *  which the gate refuses — the same fail-closed direction as the rest of the rule. */
function assetIndex(): Record<string, string> {
  if (assetMap) return assetMap;
  try {
    const parsed = JSON.parse(
      readFileSync(join(process.cwd(), 'src', 'data', 'car-image-assets.json'), 'utf8'),
    ) as { files?: Record<string, string> };
    assetMap = parsed.files ?? {};
  } catch {
    assetMap = {};
  }
  return assetMap;
}

/**
 * The licence record that lists a picture file, from the generated map
 * (`apps/web/src/data/car-image-assets.json`), or null when no record lists it.
 *
 * The display gate is per file, not per folder. The folder holds two records that
 * are not interchangeable — the owner's 199 pictures (`cars-pass-images`, displayed
 * by his instruction of 2026-12-22) and the 54 illustrations of the earlier pass
 * (`cars-pass-images-project-renders`, withheld) — and a single record for the whole
 * folder showed a withheld picture as soon as a row's key reached one. A file with
 * no record resolves to null, which the gate refuses: the map fails closed.
 */
export function assetIdForFile(file: string): string | null {
  return assetIndex()[basename(file)] ?? null;
}

const HASH = /-[0-9a-f]{8}$/;
/** A key that ends in the pipeline's suffix names one file and nothing else. */
const KEY_HAS_SUFFIX = /-[0-9a-f]{8}\.[a-z0-9]+$/i;

/** `byStem` holds the single file a stem means, or null when two files share it. */
type Index = { exact: Map<string, string>; byStem: Map<string, string | null> };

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
  const byStem = new Map<string, string | null>();
  for (const file of files) {
    if (!/\.(jpe?g|png|webp|avif)$/i.test(file)) continue;
    exact.set(file, file);
    /* Two rows of the same car (a comfort and a luxury trim) resolve to the same
       file. A stem that more than one file answers to is recorded as ambiguous
       and never resolves: the first name in order was stable, but it was also
       another car's picture whenever the row's own file was missing. */
    const stem = stemOf(file);
    byStem.set(stem, byStem.has(stem) ? null : file);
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
  const stem = basename(file, extname(file));
  if (KEY_HAS_SUFFIX.test(file)) {
    /* The key already carries the suffix, so it named one file. The same
       stem in another format (the owner's WebP batch against a .jpg key)
       is that same file; any other stem is a different car. Only an
       unambiguous single match resolves. */
    const sameStem = [...idx.exact.keys()].filter((f) => basename(f, extname(f)) === stem);
    return sameStem.length === 1 ? sameStem[0] : null;
  }
  const held = idx.byStem.get(stemOf(file));
  if (held) return held;
  /* A file whose suffix is not eight hex characters still belongs to the stem,
     but only when it is the one file that can be meant. Format may differ:
     a .webp owner file answers a .jpg key when it is the only candidate. */
  const loose = [...idx.exact.keys()].filter((f) => f.startsWith(`${stemOf(file)}-`));
  return loose.length === 1 ? loose[0] : null;
}

/* One header read per file per process: a page can ask for the same picture from
   several slots, and the size of a committed file never changes. */
const SIZES = new Map<string, { width: number; height: number } | null>();

/** Read a picture's pixel size from its own header; null when unreadable. */
function imageSize(path: string): { width: number; height: number } | null {
  const held = SIZES.get(path);
  if (held !== undefined) return held;
  const read = readImageSize(path);
  SIZES.set(path, read);
  return read;
}

function readImageSize(path: string): { width: number; height: number } | null {
  let buf: Buffer;
  try {
    buf = readFileSync(path);
  } catch {
    return null;
  }
  return webpSize(buf) ?? jpegSize(buf);
}

/**
 * WebP dimensions from the RIFF header: VP8X (canvas size, stored minus
 * one), VP8L (14-bit packed size) and lossy VP8 (frame header scale bits
 * masked off). The owner's batches are 2048x1152 WebP; without this the
 * slot reserved the 840x630 fallback box for every one of them.
 */
export function webpSize(buf: Buffer): { width: number; height: number } | null {
  if (
    buf.length < 30 ||
    buf.toString('ascii', 0, 4) !== 'RIFF' ||
    buf.toString('ascii', 8, 12) !== 'WEBP'
  ) {
    return null;
  }
  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8X') {
    return {
      width: 1 + buf.readUIntLE(24, 3),
      height: 1 + buf.readUIntLE(27, 3),
    };
  }
  if (chunk === 'VP8L') {
    if (buf[20] !== 0x2f) return null;
    const bits = buf.readUInt32LE(21);
    return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >> 14) & 0x3fff) };
  }
  if (chunk === 'VP8 ') {
    /* Frame tag (3) + start code 9d 01 2a (3), then 14-bit dimensions. */
    if (buf[23] !== 0x9d || buf[24] !== 0x01 || buf[25] !== 0x2a) return null;
    return {
      width: buf.readUInt16LE(26) & 0x3fff,
      height: buf.readUInt16LE(28) & 0x3fff,
    };
  }
  return null;
}

function jpegSize(buf: Buffer): { width: number; height: number } | null {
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
 * picture's own licence record is not `displayed`. The record is the file's, not the
 * folder's: the owner's 199 pictures are displayed by his instruction of 2026-12-22,
 * the 54 illustrations of the earlier pass are withheld, and a file no record lists
 * is refused. The key itself comes from the API, which serves it only for a published
 * `vehicle_images` row whose licence is approved — so a picture is shown only when a
 * model and a version link it and its own record allows it.
 */
export function carPhoto(
  image: string | null | undefined,
  display: DisplayState | null | undefined,
): CarPhotoInfo | null {
  const file = photoFile(image);
  if (!file) return null;
  if (!isDisplayed(display, assetIdForFile(file))) return null;
  /* The 840 px derivative, not the source: the gallery draws this picture about
     420 px wide on a phone and 880 px on the widest layout, and the sources are
     1,280-1,700 px and 100-200 kB. The derivative is written by
     tools/images/make-derivatives.py; the source stays in the repository
     untouched. */
  const served = imageSize(join(DIR, '840', file));
  const wider = imageSize(join(DIR, '1680', file));
  if (!served) {
    /* No derivative written yet (a fresh owner WebP batch linked before
       make-derivatives ran): serve the original itself rather than a
       /cars/840/ path that 404s. Its real size reserves the slot. */
    const original = imageSize(join(DIR, file));
    if (!original) return null;
    return {
      src: `/cars/${file}`,
      srcSet: `/cars/${file} ${original.width}w`,
      width: original.width,
      height: original.height,
      alt: '',
    };
  }
  /* Every descriptor is the width the file itself has, and the intrinsic sizes
     belong to the file `src` serves. The 1680 step is not 1680 px for every
     picture (the owner's originals are 1,280 wide, and a derivative never
     upscales), so a fixed `1680w` told the browser a width the file does not
     have, and width/height described the original while the browser drew the
     840 file. A step that is not wider than the one before it is not offered. */
  const steps = [`/cars/840/${file} ${served.width}w`];
  if (wider && wider.width > served.width) {
    steps.push(`/cars/1680/${file} ${wider.width}w`);
  }
  return {
    src: `/cars/840/${file}`,
    srcSet: steps.join(', '),
    width: served.width,
    height: served.height,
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
  /* A withheld picture counts as missed: the count is what the pages show. Each
     file is judged by its own record, the same gate carPhoto applies. */
  for (const row of rows) {
    const file = photoFile(row.image);
    if (file && isDisplayed(display, assetIdForFile(file))) resolved.push(row.id);
    else missed.push(row.id);
  }
  return { resolved, missed };
}
