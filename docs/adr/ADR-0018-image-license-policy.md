# ADR-0018: image licence policy (ACCEPTED)

Status: ACCEPTED. Date: 2026-12-12. Scope: every picture in `apps/web/public`,
every row in `media_assets`, `vehicle_images` and `product_images`, and every
record in `docs/licenses/images.json`.

## Context

The platform is going to sell access to a catalogue of real cars, so every
picture on it has to be one the project is allowed to show commercially. Today
the repository holds the machinery to enforce that and no written rule to
enforce it against:

- The database refuses to publish a picture without an approved licence:
  `license_guard()` on `media_assets`, `vehicle_images`, `product_images` (and
  the two 3D tables), and `license_is_approved()` as the single definition of
  "approved" (verified, commercial use allowed, verified_by and verified_at set,
  evidence attached).
- The API re-checks it in code instead of trusting a status column:
  `LicensesService.isApproved()` / `publicInfo()`, `servablePictureSql()`, and
  the effective content level (`EFFECTIVE_LEVEL_SQL`), which caps a car at level
  1 with no approved licensed image however high its stored level is.
- What is missing is the part a person reads before deciding whether to use a
  picture: which sources are allowed, which are never allowed, and what has to be
  written down for each one.

The state of the records as this ADR is written, counted from
`docs/licenses/images.json` (16 records, 186 file paths): 3 records state a
licence, 5 carry `UNKNOWN: ...` text, and 8 carry no licence field at all. The
repo is therefore already out of policy, and the policy below has to be written
so that it stops the bleeding without pretending the old records say something
they do not.

## Decision

### The four accepted types

| `licenseType`             | What it means                                                                                                                              | The record must carry                                                                                                                 |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| `wikimedia`               | A file from Wikimedia Commons, under the licence its file page states (CC0, CC BY, CC BY-SA, or public domain).                            | The file page URL, the licence deed URL, the author, and the attribution text the deed requires.                                      |
| `manufacturer-authorized` | A picture the manufacturer or its press/media library supplies under written permission, or under an explicit licence stated on that page. | The permission reference (who granted it, when, where it is recorded), the licence URL, the retrieval date.                           |
| `generated`               | A picture produced for this project by its own image pipeline, or authored by the project owner and supplied by him.                       | The pipeline manifest path and prompt (see `apps/web/public/images/vehicles/ai/manifest.json`), or the date of the owner's statement. |
| `placeholder`             | A labelled stand-in that is not a photograph of the car.                                                                                   | The label it renders, and what it stands in for. It must show the PLACEHOLDER mark on the page.                                       |

### The four rejected types

| Value                  | Why it is never accepted                                                                                                                                                                                                                                 |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `unknown`              | No licence is established. "Probably fine" is not a licence; the record says what it does not know.                                                                                                                                                      |
| `google-images`        | A search-result picture. The search page grants nothing, and the rightsholder is not even identified.                                                                                                                                                    |
| `pinterest`            | A pin. Pinterest's own terms disclaim the rights in what users pin, so a pin is evidence of nothing.                                                                                                                                                     |
| `manufacturer-website` | A picture lifted from a manufacturer's site without permission. This is the one people reach for, and the one that ends a commercial platform: press images are licensed per use, and a car maker's site grants no redistribution right by being public. |

A picture that arrives from any of those four sources is not "used carefully";
it is not used. The only path from one of them is to obtain the real licence and
re-record the picture under an accepted type.

## Enforcement: three gates, no fourth

1. **API gate (already in place).** `license_guard()` triggers + `license_is_approved()`
   in Postgres, `LicensesService.isApproved()` in the API, `servablePictureSql()`
   for the generated-picture rule, and `EFFECTIVE_LEVEL_SQL` for the content
   level. A picture whose licence is not approved cannot be served, whatever its
   row status says. This ADR adds nothing here: it records that the gate exists
   and that no image work may route around it.

2. **DOM gate (already in place, made explicit).** The page renders from the
   record, not from a hardcoded string: the studio reads
   `docs/licenses/3d-models.json` at build time and renders the PLACEHOLDER
   notice and the credits list from it, and `isApprovedForProduction()` reads
   `approvalStatus` so an asset that arrives without a status keeps its warning
   badge. An image whose record does not exist is not rendered at all; a
   stand-in renders the PLACEHOLDER mark.

3. **CI gate (new in this change).** `scripts/check-license-compliance.ts`, run
   as `pnpm check:license-compliance` in the `quality` job of `ci.yml`, directly
   after `pnpm check:licenses`. It fails on: a record declaring one of the four
   rejected types; a record declaring a type that is not one of the four
   accepted ones; a `wikimedia` / `manufacturer-authorized` record with no
   licence URL; a record dated on or after 2026-12-12 with no `licenseType` at
   all; a picture file on disk with no record; and, when `DATABASE_URL` is set,
   a published row in the three picture tables without an approved licence or a
   licence row with an empty `source_url`. It reports the pre-policy records as
   legacy debt without failing on them, and `--strict` fails on that debt too.

The gate checks records, not pixels: it cannot tell whether a licence URL is
honest, only that the record claims a licence of an allowed kind and points at
it. That is why the four rejected types matter more than the four accepted ones:
they are the cases where the URL would be a lie.

## No exceptions

1. **No picture without a record.** A file in the tree with no licence record is
   a violation, not an oversight to fix later. The asset is removed or the
   record is written; there is no third option.
2. **No record without a source and a date.** Every record names where the
   picture came from and when it was retrieved. A licence claim with no source
   is a guess, and this project's data rule already says a value with no source
   is not a value.
3. **No type accepted because of who supplied it or how convenient it is.** An
   owner-supplied picture, a reviewer's favourite render, a picture that fits a
   page perfectly: each still has to be `generated` with his statement recorded,
   or `manufacturer-authorized` with the permission recorded, or it is not used.
4. **No bypass.** No `// license-ignore` comment, no per-file allowlist, no
   `continue-on-error` on the step, no "temporary" skip. The only two ways past
   the gate are deleting the asset or producing the licence. The legacy list is
   not an exception to this: it is frozen debt that can only shrink, and
   `--strict` already fails on it.

## Legacy debt (recorded here, not hidden)

Order 005 forbids editing any existing image or licence record, so the pre-policy
records are not rewritten by this change. All 16 predate the policy and none
carries a machine-readable `licenseType`, so the gate prints all 16 as legacy
debt on every run. Of those 16, **13 do not establish a licence at all**:

- **5 records carrying `UNKNOWN: ...` text** (`img-home-hero`,
  `img-home-section-cards`, `img-home-hero-generated-candidates`,
  `img-design-reference-crops`, `img-vehicle-ai-renders`, all dated 2026-12-06 to
  2026-12-09). Their own text says no licence exists. Under this policy they are
  `unknown`, which is a rejected type, and they are in the repository today.
- **8 records with no licence field at all** (`studio-stage-hero`,
  `cars-pass-images` — 54 files, `studio-wheel-images`,
  `img-home-hero-render-v4` to `v7`, `map-world-ne-110m`). Nothing is claimed,
  so nothing can be relied on.

The remaining three (`img-home-hero-render-v1`, `img-home-hero-render-v2-superseded`,
`img-home-hero-render-v3`) state a licence in prose ("generated render supplied
for this project") that an accepted type would capture, but they carry no
`licenseType` field and this change may not add one to them.

Closing the debt needs a decision that is the owner's, not this ADR's: either he
confirms authorship of the pictures he supplied (making them `generated` with
his statement recorded), or the pictures are replaced with generated ones. Until
then the debt is visible in the CI log on every run and cannot grow: a record
dated on or after 2026-12-12 without a type fails the build.

## Consequences

- Adding a picture now costs a record: type, source, licence URL, retrieval
  date, and for a Wikimedia file the attribution text. That is the price of
  selling a catalogue.
- The gate runs in the `quality` job, which has no database, so its database
  half is skipped there and prints that it was skipped. The database half is a
  second opinion for a machine that has `DATABASE_URL`; the database's own
  triggers and `license_is_approved()` remain the enforcement of record.
- `pnpm check:licenses` (the older gate) still answers a different question: is
  every asset file listed in a table at all. This gate answers whether the
  record it is listed under says something allowed. Both stay.
