# Company licensing — what we take from a carmaker, and what we never take

VISION describes real cars made by real companies. That gives four separate rights questions, and
they are answered separately. Conflating them is how a catalogue ends up shipping a logo it was
never allowed to use.

| Class               | What it covers                                                                           | Current position                                                                                                                  |
| ------------------- | ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| **Data**            | makes, models, generations, production years, trims, specifications, market availability | **approved**, from cited public sources, with provenance on every row                                                             |
| **Images**          | photographs and renders of a company's cars                                              | **only with a recorded licence a person verified**; otherwise the card shows a neutral placeholder                                |
| **3D**              | geometry, textures, interiors of a company's cars                                        | **only free-licensed models** (CC0, CC-BY, explicit commercial), per model, with the marque refused where its rights were refused |
| **Names and logos** | the marque name and the marque's marks                                                   | **name: used to describe the data. Logo: not used** without a recorded permission                                                 |

## 1. Data

The catalogue's facts come from sources that can be cited, and each row keeps its source:

- `data_sources` holds one row per source, with a URL that `0010` made `NOT NULL` and `UNIQUE`, and
  an optional `asset_licenses` link for the source's terms.
- NHTSA vPIC is the ingestion source: a public-domain U.S. Government API (`17 U.S.C. 105`), so
  commercial use is allowed and no attribution is required. That licence is recorded as an
  `asset_licenses` row and linked, rather than described in a comment.
- Wikimedia Commons is read for licence metadata only. No Commons image is copied into the
  database, because a Commons licence is per file and an image needs a licence record a person
  verified.
- Every value carries its source, its fetch date and the quote it came from. A value with no source
  is refused, and `NULL` beats a guess.

Nothing in this class needs a carmaker's permission: it is published specification data, cited.

## 2. Images

An image of a company's car is a different thing from the fact that the car exists. The rules, in
the order they are applied:

1. A file needs a licence record (`asset_licenses` row or a `docs/licenses/*.json` entry) before it
   can sit in the public directory at all — `check:licenses` enforces it.
2. A **published** row needs an **approved** licence: verified, commercial use allowed, evidence
   attached, reviewer and date recorded.
3. A real-brand model with no licensed, rights-reviewed photo gets the **neutral placeholder**. It
   does not get an AI-generated picture that resembles the car, even labelled illustrative.
4. No CC BY-SA photograph in the published version: share-alike would spread to the platform.
5. No marque mark is added to an image, a card or a render without a recorded permission.

See [image-licensing.md](image-licensing.md) for the field-by-field record and the database guards.

## 3. 3D

3D is the strictest class, because the studio modifies the geometry and the platform ships the
result. The licence must allow commercial use **and** modification, which rules out CC-BY-NC,
CC-BY-ND and CC-BY-SA before any question of quality arises; view-only, personal-use-only and
unknown are refusals too. The selection criteria and the refusals are in
[3d-pipeline.md](3d-pipeline.md).

A carmaker's own 3D configurator asset is not a candidate. Those are not licensed for
redistribution, and no amount of attribution makes them so.

## 4. Names and logos

- The **name** is used to describe the car the data is about, in Latin script, in both locales:
  brand names stay English inside the Arabic UI by the project's own bilingual rule. A name is not
  a logo, and it carries no claim of endorsement.
- The **logo** is not used. `asset_licenses.brand_logo_rights` exists for exactly this permission
  and it is `NULL` on every row today; nothing has been granted, so nothing is shown.
- The brand-mark review of the owner's own images is recorded as **UNKNOWN, not reviewed**. That is
  the honest state and it stays visible rather than being rounded up to "fine".

## 5. The Mercedes-Benz case

Mercedes-Benz is the one marque where the four answers are not the same, and it is worth writing
down because it is the template for the next company that answers.

| Class      | Status                                                                                                                                                                      | Where it is recorded                                                                                                                                              |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Data**   | **approved** — carried in the catalogue like any other make, sourced and cited                                                                                              | ingestion manifests and `data_sources`; the brand and its models appear in the search results in [`m1-wp4-search-report.md`](../reports/m1-wp4-search-report.md)  |
| **Images** | **rejected** — no Mercedes-Benz image has a verified, commercial-use licence; the cards use the neutral placeholder, and a generated stand-in for the real model is refused | `docs/licenses/images.json` has no approved Mercedes-Benz record; the placeholder rule is in [image-licensing.md](image-licensing.md) §2                          |
| **3D**     | **rejected** — the marque is refused before scoring, whatever the model's licence says                                                                                      | `BRAND_3D_REFUSED` in `scripts/3d/compare-models.ts`: _"Mercedes-Benz 3D is refused (rights refused 2026-12-09); the catalogue keeps the data and the name only"_ |
| **Logo**   | **not used** — no badge, no mark, no emblem, in any image, card or render                                                                                                   | `brand_logo_rights` is `NULL`; the "no logos/trademarks without permission" rule is applied at review                                                             |

The important part is that the four rows are independent. Refusing the 3D does not remove the car
from the catalogue, and keeping the data does not license the pictures. A single "Mercedes is
blocked" flag would have been wrong in three of the four directions.

## 6. What would change any of this

A written permission from the company, recorded like any other licence:

1. an `asset_licenses` row with `license_type` naming the agreement, `source_url` pointing at the
   document, `commercial_use_allowed` true, `modification_allowed` as the agreement says,
   `brand_logo_rights` true only if the marks are included, and `attribution_text` as required;
2. the evidence stored as a `media_assets` row and linked through `evidence_media_asset_id`;
3. the row verified through `fn_approve_verified` with a reviewer and a reason;
4. only then can content that depends on it be published — the guards refuse it before that.

Until then the answer for that company's images and geometry is no, and the catalogue still works
because data does not depend on it.

## 7. Standing constraints

- **No paid licences and no money committed** at this stage: the project runs at zero cost, so a
  company's paid asset library is out of scope by budget, not only by rights.
- **Nothing is sent to a carmaker** as part of this work, and no agreement is negotiated by an
  agent. A permission is a decision for the owner.
- **A permission is per company and per class.** A licence for photographs does not cover 3D, and a
  licence for 3D does not cover the logo.
- **The record is the source of truth**, not this page: if the two ever disagree, the
  `asset_licenses` row and its evidence win, and this page is corrected.

## Evidence

- `packages/db/migrations/0001_baseline_v1.3.1.sql` — `asset_licenses` (`brand_logo_rights`,
  `evidence_media_asset_id`) and the five `license_guard` triggers.
- `scripts/3d/compare-models.ts` — `BRAND_3D_REFUSED`, with the refusal date.
- `docs/licenses/images.json`, `docs/licenses/IMAGE-LOG.md` — the image records and their status.
- `scripts/ingestion/source-registry.ts` — the registered sources and their recorded terms.
- `docs/reports/ASSET-RIGHTS-AUDIT.md` — the read-only rights audit of the assets in the repo.
