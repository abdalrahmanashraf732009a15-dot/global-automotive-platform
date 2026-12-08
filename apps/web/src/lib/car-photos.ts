import fs from 'node:fs';
import path from 'node:path';

/** The catalogue's per-car photographs.
 *
 * A separate sourcing pass lands licensed pictures under
 * public/images/cars/ with a manifest.json that maps a vehicle id to its file
 * name. Nothing is invented here: if the manifest is not there yet, or a car is
 * not in it, that car simply has no photograph and its card carries no picture
 * box at all.
 *
 * The owner's own three cars are not part of the manifest: their pictures are
 * cut from his mockup and he asked for them to stay exactly as they are, so
 * they win over anything the manifest says. */
const DIR = path.join(process.cwd(), 'public', 'images', 'cars');

export function photoManifest(): Record<string, string> {
  try {
    const raw = fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8');
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, string> = {};
    for (const [id, file] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof file === 'string' && file.length > 0) {
        out[id] = file.startsWith('/') ? file : `/images/cars/${file}`;
      }
    }
    return out;
  } catch {
    return {};
  }
}

/** The manifest is keyed by the car's slug ("honda-cr-v"), because that is what the
 * sourcing pass records. The catalogue, the compare page and the car page only ever
 * hold the vehicle's id, which is a UUID, so a lookup by id alone silently misses
 * every sourced picture. This resolves a photograph by id first and then by the slug
 * built from the same make and model the manifest was written from. */
export function photoForVehicle(
  manifest: Record<string, string>,
  v: { id?: string; make: string; model: string },
): string | undefined {
  const byId = v.id ? manifest[v.id] : undefined;
  if (byId) return byId;
  const slug = `${v.make} ${v.model}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return manifest[slug];
}

export interface PhotoCredit {
  author: string;
  license: string;
  /** The licence's own URL, so the credit line can link the licence itself and
   *  not only the file page: CC BY-SA asks for the licence to be named and linked. */
  licenseUrl?: string;
  sourceUrl: string;
}

/** The credit a sourced picture must carry wherever it is published.
 *
 * The licence records are the source of truth (docs/licenses/images.json), matched by
 * the file each record lists. A picture with no record, or one whose licence needs no
 * attribution (CC0), returns undefined and the card shows no line. */
export function creditFor(photo: string): PhotoCredit | undefined {
  try {
    const raw = fs.readFileSync(
      path.join(process.cwd(), '..', '..', 'docs', 'licenses', 'images.json'),
      'utf8',
    );
    const parsed = JSON.parse(raw) as {
      assets?: {
        files?: string[];
        author?: string;
        license?: string;
        licenseUrl?: string;
        sourceUrl?: string;
        attributionRequired?: boolean;
      }[];
    };
    const repoPath = `apps/web/public${photo}`;
    const rec = (parsed.assets ?? []).find((a) => (a.files ?? []).includes(repoPath));
    if (!rec || !rec.attributionRequired) return undefined;
    if (!rec.author || !rec.license || !rec.sourceUrl) return undefined;
    return {
      author: rec.author,
      license: rec.license,
      licenseUrl: rec.licenseUrl,
      sourceUrl: rec.sourceUrl,
    };
  } catch {
    return undefined;
  }
}

/** The credit lines for a whole photo map, keyed the same way. */
export function creditsFor(photos: Record<string, string>): Record<string, PhotoCredit> {
  const out: Record<string, PhotoCredit> = {};
  for (const [id, photo] of Object.entries(photos)) {
    const c = creditFor(photo);
    if (c) out[id] = c;
  }
  return out;
}
