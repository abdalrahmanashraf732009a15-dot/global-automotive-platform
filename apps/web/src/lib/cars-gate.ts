import { isDisplayed, type DisplayEntry } from './image-display';

/**
 * Whether a catalogue picture may be served from its own URL (the access gate on
 * `/cars/*`).
 *
 * The pages already refuse a picture the display rule does not allow: the card asks
 * `carPhoto`, which asks `isDisplayed`, and draws a placeholder instead. The files
 * themselves were never asked. They sit in `apps/web/public/cars` and a request for
 * `/cars/image-53e82e3c.jpg` was answered by the filesystem, so a picture withheld in
 * the database stayed downloadable by anyone holding the URL: the containment decision
 * stopped the page, not the file. This module is the rule that closes that path, and
 * it is deliberately the same rule the pages use, applied to the same record.
 *
 * Two records answer for one file, and both are read together:
 *
 *  - the picture's own display record (`media_assets`, keyed by the asset id the map
 *    `src/data/car-image-assets.json` gives the file), through `isDisplayed` — the
 *    licence family, the verifier, the date and the reason the page requires;
 *  - the `vehicle_images` rows that place the file on a car, because the containment
 *    plan hides one picture by changing its row (`status` and `display_status`), not
 *    its asset record. A file with no such row is a file no page places anywhere, and
 *    it is refused like an unrecorded one.
 *
 * The direction is fail closed throughout: no record, an unreadable database, a row
 * that is withheld or no longer published, and the answer is no. The reason is kept
 * for the tests and the report; the response never carries it, because a 404 that
 * says why would tell the reader the file exists.
 */

/** The folders a picture is served from: the source, and the two derivatives. */
const DIRECTORIES = new Set(['', '840', '1680']);

/** A picture file name. No slash, no traversal, and only the formats the site ships. */
const PICTURE = /^[A-Za-z0-9][A-Za-z0-9._-]*\.(?:jpe?g|png|webp|avif)$/i;

export type CarsPath = { dir: '' | '840' | '1680'; file: string };

/**
 * The picture a `/cars/*` path names, or null when the path is not one of the three
 * shapes the site serves (`/cars/<file>`, `/cars/840/<file>`, `/cars/1680/<file>`).
 * Anything else is refused before a database is asked anything.
 */
export function carsFileFromPath(segments: readonly string[]): CarsPath | null {
  if (segments.length === 0 || segments.length > 2) return null;
  const file = segments[segments.length - 1];
  const dir = segments.length === 2 ? segments[0] : '';
  if (!DIRECTORIES.has(dir)) return null;
  if (!PICTURE.test(file)) return null;
  if (file.includes('..')) return null;
  return { dir: dir as CarsPath['dir'], file };
}

/** One `vehicle_images` row that places the file on a car, as the gate reads it. */
export type CarsImageRow = { status: string; display_status: string };

/** What the database said about one file. `null` rows mean the read failed. */
export type CarsGateFacts = {
  recordId: string | null;
  record: DisplayEntry | null;
  imageRows: CarsImageRow[] | null;
};

export type CarsGateReason =
  | 'served'
  | 'no-record'
  | 'record-not-displayed'
  | 'no-state'
  | 'no-image-row'
  | 'image-unpublished'
  | 'image-withheld'
  | 'image-not-displayed';

export type CarsGateVerdict = { serve: boolean; reason: CarsGateReason };

/** The verdict for one file. Every branch that is not the display rule's yes is a no. */
export function gateCarsFile(facts: CarsGateFacts): CarsGateVerdict {
  const { recordId, record, imageRows } = facts;
  if (!recordId) return { serve: false, reason: 'no-record' };
  /* The same function the card and the detail page call, over the one record the
     file belongs to. A record that is not `displayed`, or a licence that is not one
     of the seven, or a verification without a name, a date and a reason, is a no. */
  if (!record || !isDisplayed({ [recordId]: record }, recordId)) {
    return { serve: false, reason: 'record-not-displayed' };
  }
  /* The database could not be read. The page draws its placeholder in that case, and
     so does this: a file whose record cannot be checked is not served. */
  if (imageRows === null) return { serve: false, reason: 'no-state' };
  if (imageRows.length === 0) return { serve: false, reason: 'no-image-row' };
  /* The two records are independent, and either one refuses the file on its own: the
     asset record saying `displayed` does not rescue a `vehicle_images` row that is
     withheld or archived, and a published row does not rescue an asset record that is
     not displayed (that branch returned above). This is the owner's condition of
     2026-12-29 stated as code, not left to the reader's judgement: the containment
     plan may hide a picture by changing only its image row, so the gate has to refuse
     on the row alone. One withheld or unpublished row is enough: the file is one file,
     and if the car it was placed on has been hidden the bytes are hidden with it. */
  if (imageRows.some((row) => row.display_status === 'withheld')) {
    return { serve: false, reason: 'image-withheld' };
  }
  /* `not_displayed` is the column default and what publish-approve leaves behind:
     a published row that was never marked displayed is hidden on every page, so
     its direct URL is refused too. Only `displayed` on every row serves. */
  if (imageRows.some((row) => row.display_status !== 'displayed')) {
    return { serve: false, reason: 'image-not-displayed' };
  }
  if (imageRows.some((row) => row.status !== 'published')) {
    return { serve: false, reason: 'image-unpublished' };
  }
  return { serve: true, reason: 'served' };
}
