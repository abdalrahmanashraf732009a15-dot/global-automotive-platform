/* Which licence kinds the catalogue importer may stage a picture under.
 *
 * The importer does not decide whether a picture may be shown: `license_is_approved()`
 * does, and a staged licence is written `unverified` so nothing here publishes
 * anything. What this file decides is narrower, and it is a decision about
 * provenance: the picture must be one this project made or was given, not a third
 * party's photograph that happens to sit in the folder.
 *
 * Two kinds qualify today, both recorded in `docs/licenses/images.json`:
 *   - `generated-image`: the illustrations the catalogue pass shipped with the data
 *     file, under the asset `cars-pass-images`;
 *   - `owner-image`: the 199 files the owner delivered on 2026-12-22 for the
 *     catalogue rows, under the asset `owner-images-2026-12-22`.
 *
 * META-007 F02: the check was `record.kind !== 'generated-image'`, so every owner
 * picture was reported as `licence record kind owner-image` and no row could stage
 * one. The list is here, in one place, so the next kind is a line rather than a
 * condition buried in the import loop.
 */

export const SERVABLE_IMAGE_KINDS = Object.freeze(['generated-image', 'owner-image']);

/**
 * True when a licence record's kind is one the importer may stage.
 * A missing kind, an empty string and an unknown kind are all false: the importer
 * reports them instead of guessing.
 */
export function isServableImageKind(kind) {
  return typeof kind === 'string' && SERVABLE_IMAGE_KINDS.includes(kind);
}
