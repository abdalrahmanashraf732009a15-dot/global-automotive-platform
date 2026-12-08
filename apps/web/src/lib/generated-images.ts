import fs from 'node:fs';
import path from 'node:path';

/* Generated illustrations.
 *
 * The owner's catalogue is moving from licensed photographs to generated images,
 * and a generated image is not a photograph: there is no author to credit, no
 * licence to name and no Commons file page. Forcing one into the licensed
 * record would either invent a licence or leave a field empty with no
 * explanation, so it gets its own record and its own caption on the page.
 *
 * The one thing the page must never do is let a generated car read as a real
 * one. Every record says what it was generated as, the date, and the caption
 * beside the picture says it is illustrative.
 *
 * Two sizes exist: 1600x1000 for the car page and 800x500 for a card. A set can
 * arrive half-finished, so a missing size falls back to the other and a model
 * with neither file behaves exactly as it did before: no picture, and the card
 * says so in words instead of drawing a car. */

export type GeneratedImageSize = 'large' | 'small';

export interface GeneratedImageRecord {
  /** What the picture was generated as: the car, its generation, the year. */
  generatedAs: string;
  /** The day the file was produced, ISO date. */
  createdAt: string;
  /** The pixel size of each file, so the page reserves the box before the
   *  picture arrives instead of shifting the layout. */
  pixels: Record<GeneratedImageSize, { w: number; h: number }>;
  files: Partial<Record<GeneratedImageSize, string>>;
}

/** Keyed by catalogue model id (makeSlug plus the dataset model id). */
export const GENERATED_IMAGES: Record<string, GeneratedImageRecord> = {
  /* Empty on purpose. The Nissan Patrol illustration was withdrawn from the published
     build: a generated picture of a car is not something the owner asked to publish,
     and the record and the two files are kept in internal/review/removed-images. A
     model with no record here behaves as it did before any generated image existed:
     no picture, and the page says so in words. */
};

const PUBLIC_DIR = path.join(process.cwd(), 'public');

function fileExists(src?: string): src is string {
  if (!src) return false;
  return fs.existsSync(path.join(PUBLIC_DIR, src.replace(/^\//, '')));
}

export interface GeneratedImageSrc {
  src: string;
  kind: 'generated';
  generatedAs: string;
  createdAt: string;
  w: number;
  h: number;
  /** True when the size asked for was not on disk and the other one was used. */
  substituted: boolean;
}

/** The generated picture for a model at the size a surface asks for, or
 *  undefined when the model has no generated image or neither file is on disk. */
export function generatedFor(
  modelId: string,
  want: GeneratedImageSize,
): GeneratedImageSrc | undefined {
  const record = GENERATED_IMAGES[modelId];
  if (!record) return undefined;
  const other: GeneratedImageSize = want === 'large' ? 'small' : 'large';
  const order: GeneratedImageSize[] = [want, other];
  for (const size of order) {
    const file = record.files[size];
    if (!fileExists(file)) continue;
    return {
      src: file,
      kind: 'generated',
      generatedAs: record.generatedAs,
      createdAt: record.createdAt,
      w: record.pixels[size].w,
      h: record.pixels[size].h,
      substituted: size !== want,
    };
  }
  return undefined;
}

/** The record alone, for the caption, whether or not a file has landed yet. */
export function generatedRecord(modelId: string): GeneratedImageRecord | undefined {
  return GENERATED_IMAGES[modelId];
}
