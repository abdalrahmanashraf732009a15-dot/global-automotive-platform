/* Which licence kinds the catalogue importer may stage a picture under, and what
 * it records when it does.
 *
 * The importer does not decide whether a picture may be shown: `license_is_approved()`
 * does, and a staged licence is written `unverified` so nothing here publishes
 * anything. What this file decides is narrower, and it is a decision about
 * provenance: the picture must be one this project made or was given, not a third
 * party's photograph that happens to sit in the folder.
 *
 * Two kinds qualify today, both recorded in `docs/licenses/images.json`:
 *   - `generated-image`: the illustrations the catalogue pass shipped with the data
 *     file, under the asset `cars-pass-images-project-renders`;
 *   - `owner-image`: the 199 files the owner delivered on 2026-12-22 for the
 *     catalogue rows, under the asset `cars-pass-images`.
 *
 * The two are not interchangeable, which is why the family follows the kind rather
 * than being written once: an owner picture is the owner's own file, and the source
 * of the licence is his authorisation of 2026-12-22 — not a claim that any vehicle
 * maker permitted its use. A generated illustration is the project's own output.
 * Writing an owner picture as `project_generated` would misstate where it came
 * from, and the API withholds `project_generated` from the catalogue anyway
 * (apps/api/src/vehicles/vehicles.service.ts), so the picture could never be served.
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

/**
 * The licence family a staged picture is recorded under, or null for a kind the
 * importer may not stage. `owner-image` is the owner's own file, so it is
 * OWNER-GENERATED; `generated-image` is the project's own output.
 */
export function licenceTypeFor(kind) {
  if (kind === 'owner-image') return 'owner_generated';
  if (kind === 'generated-image') return 'project_generated';
  return null;
}

/**
 * The note written on the staged licence row, from the record the picture came
 * from. It names the source of the licence and says what is not claimed:
 *
 *   - an owner picture: the source is the owner's delivery of 2026-12-22 and his
 *     authorisation to serve his own files. No permission from any vehicle maker is
 *     claimed, and the marks visible in the picture have not been reviewed;
 *   - a generated illustration: the project's own output, no third-party rights.
 *
 * Neither text says the picture is a photograph of the physical car, because
 * neither is one.
 */
export function evidenceText(record) {
  const where = `docs/licenses/${record.table} asset ${record.id} (kind ${record.kind})`;
  if (record.kind === 'owner-image') {
    return (
      `Illustrative picture, not a photograph of the physical car. Evidence: ${where}. ` +
      "Source: the owner's own delivery of 2026-12-22 (Telegram 212369622), mapped file by file " +
      'in docs/licenses/owner-images-2026-12-22.json, with his authorisation to serve his files. ' +
      'No permission from any vehicle maker is claimed, and the marks in the picture are not ' +
      'reviewed. The page must label it illustrative.'
    );
  }
  return (
    `Illustrative image, not a photograph of the physical car. Evidence: ${where}. ` +
    'Supplied for this project; no third-party rights. The page must label it illustrative.'
  );
}
