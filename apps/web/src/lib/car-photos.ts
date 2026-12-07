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
