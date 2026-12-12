# ADR-0019: 3D asset licence policy (ACCEPTED)

Status: ACCEPTED. Date: 2026-12-12. Scope: every model, wheel, HDRI and texture
the studio loads, every row in `vehicle_3d_models` and `assets_3d`, every record
in `docs/licenses/3d-models.json`, and every file in `docs/licenses/3d/`.

## Context

A 3D model is the asset this project is built around: the studio shows it,
rotates it, and sells the ability to modify it. A model with the wrong licence is
worse than a missing model, because a missing model looks missing and a model
with the wrong licence looks finished.

The 3D sources in play are the ones everybody uses, and each has a trap:
Sketchfab (a download button that says nothing about the licence, and a large
share of models that are view-only or personal-use), CGTrader and TurboSquid
(paid and free licences with different redistribution terms), Poly Haven and
ambientCG (CC0, no trap), and the project's own procedural models.

The repository today records 12 licence entries in
`docs/licenses/3d-models.json`: 6 records for models with `.glb` files
(`coupe`, `suv`, `wheel-aero`, `wheel-spoke`, `test-sport-001`, `test-suv-001`),
4 font records and 2 HDRI records. Every one of the 6 models already states a
licence (CC-BY-4.0, CC0-1.0, or self-made) with a source URL. The studio renders
the PLACEHOLDER notice and the credits list from this table at build time, and
`isApprovedForProduction()` reads `approvalStatus`, so a model that arrives
without a status keeps its "not approved for production" badge.

## Decision

### The five accepted types

| `licenseType` | What it means                                                                                                                                            | The record must carry                                                                |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `cc0`         | Public-domain dedication (CC0-1.0, Poly Haven, ambientCG).                                                                                               | Source URL, author if the source names one, retrieval date.                          |
| `cc-by`       | Attribution licence (CC-BY-4.0 and later).                                                                                                               | Source URL, licence deed URL, author, attribution text.                              |
| `cc-by-sa`    | Attribution + share-alike (CC-BY-SA-4.0). Allowed only where the share-alike term is acceptable for a commercial product; the record says so explicitly. | Source URL, licence deed URL, author, attribution text.                              |
| `commercial`  | A paid or free commercial licence (CGTrader, TurboSquid, a stock library) that explicitly allows use inside a product.                                   | The licence name and version, the order or licence reference, the licence terms URL. |
| `in-house`    | Made for this project: procedural models (`tools/3d/build-*.mjs`) or authored by the owner.                                                              | The producing script or the owner's statement date.                                  |

### The four rejected types

| Value                     | Why it is never accepted                                                                                                                                                                                                                                                       |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `unknown`                 | No licence established. A model with no stated licence is not usable, however good it looks.                                                                                                                                                                                   |
| `view-only`               | The source shows the model but grants no download or reuse right.                                                                                                                                                                                                              |
| `free-for-personal-use`   | Non-commercial only. This platform is going to be commercial; the licence cannot follow it.                                                                                                                                                                                    |
| `sketchfab-free-download` | A download button is not a licence. Sketchfab models carry their own licence or none; "free download" as a licence label is a placeholder for "I did not check". The record must state the licence the model page actually declares, mapped to one of the five accepted types. |

### One record per model, in two places that must agree

Every model has:

- an entry in `docs/licenses/3d-models.json` — the index the studio and the
  asset manifest read, and where the audit prose lives (`changes`, `logoCheck`,
  `approvalStatus`, `notes`);
- a licence file at `docs/licenses/3d/<modelId>.json` — the record that travels
  with the model, carrying the terms (`licenseType`, `license`, `licenseUrl`,
  `author`, `sourceUrl`, `attributionRequired`, `attributionText`,
  `retrievedAt`, `files`).

The two are not allowed to drift: the CI gate compares the mirrored fields and
fails on any difference. The reason for two files rather than one is that an
audit of a single model reads one small file, and the model cannot be copied
into a build without its licence coming with it.

**No model ships without a licence file in `docs/licenses/3d/`.** This change
adds the six files for the six models that exist today, derived from the index
(they are copies, marked `derivedFrom`, not new evidence: the evidence stays in
the index and in `docs/evidence/licenses/`).

## Enforcement

**CI gate.** `scripts/check-license-compliance.ts` (`pnpm check:license-compliance`,
in the `quality` job of `ci.yml` after `pnpm check:licenses`) fails on:

- a model record whose licence name is not a type this ADR knows;
- a model record declaring one of the four rejected types;
- a `cc0` / `cc-by` / `cc-by-sa` / `commercial` record with no licence URL;
- a model record with no `docs/licenses/3d/<modelId>.json`;
- a per-model file whose `licenseType` or mirrored fields disagree with the index;
- a `.glb` / `.gltf` file under `apps/web/public/models` that no record covers;
- when `DATABASE_URL` is set: a published row in `vehicle_3d_models` or
  `assets_3d` whose licence is not approved, and any `asset_licenses` row with a
  rejected `license_type` or an empty `source_url`.

**Database and API.** Unchanged and not to be routed around: `license_guard()` on
`vehicle_3d_models` and `assets_3d`, `license_is_approved()` as the only
definition of approved, `LicensesService.isApproved()`, and the content-level
rule that caps a car at level 2 without an approved licensed model.

**DOM.** The studio reads the index at build time and renders the credits from
`attributionText`, so a CC-BY model shows its credit on the page rather than in
a document nobody opens; `isApprovedForProduction()` keeps the "not approved"
badge on anything whose `approvalStatus` does not say otherwise.

## Attribution

An `attributionRequired: true` record must carry `attributionText` that names
the author, the source URL, the licence and the changes made. The text is
rendered on the studio page. A model whose attribution text is missing is a
violation even when the licence itself is fine: the licence is conditional on
the credit.

## Consequences

- A new model now costs: a licence check on the source page, a record in the
  index, a per-model file, and the licence URL. A model that cannot produce all
  four is not added.
- CC-BY-SA stays allowed but is flagged as a case to decide per model, because
  share-alike can reach the whole product. Nothing in the repository uses it
  today.
- The gate reads records, not geometry: it cannot detect a manufacturer's badge
  baked into a texture. That is what the `logoCheck` field and
  `docs/evidence/licenses/` are for, and they stay a human step.
