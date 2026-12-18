# WP59 — real image sources only

Order 058 / 060 Part F, owner decision 2026-12-16: _الصور: حقيقية فقط ممنوع AI، ممنوع عشوائي_.
Branch `feat/m2-wp59-real-images`, based on `612812c3aa171d3e6465d0ae778e7c24c87c89a4`
(`feat/vision-phase-a`). Migration `0029`.

## The rule this package enforces

A picture on VISION is a photograph the project holds a licence for, from a source the order
names, with the licence URL and the author credit on record — or there is no picture. A generated
picture is never one of them, and the five AI renders that stood in for catalogue cars are gone:
files deleted, records kept and quarantined.

## Sources, and what each one may serve

| Source            | Licence it may serve      | Condition recorded in the pipeline                                     |
| ----------------- | ------------------------- | ---------------------------------------------------------------------- |
| Official dealer   | `proprietary-source`      | a written permission per car: who, when, and the document's URL        |
| Wikimedia Commons | CC0, CC-BY, public domain | the licence gate runs before any download                              |
| Pexels            | Pexels License            | exact match only; `PEXELS_API_KEY` (not configured in this repository) |
| Unsplash          | Unsplash License          | exact match only; `UNSPLASH_ACCESS_KEY` (not configured)               |

Refused by name and by rule: AI-generated pictures (title, description or credit carrying an AI
marker), Google Images, Pinterest, the other search-result hosts, CC BY-SA, the non-commercial and
no-derivative classes, and any candidate whose licence URL is missing or not a URL.

## What "exact match" means

- **exact** — the source states the catalogue car's own model year;
- **generation** — the source states the generation code the catalogue records (FL5, S650, ZN8,
  ND), or a model year inside that generation's production range. The photographed year is
  recorded on the entry so a reviewer sees the difference.

Anything else is not a match and the car keeps its placeholder. Two rules keep the picture usable
in the slot: landscape before size (the card crops to fill), and the closest match before the
larger file.

## What ran

| Car                     | Result           | Licence   | Photograph                                                                               |
| ----------------------- | ---------------- | --------- | ---------------------------------------------------------------------------------------- |
| Ford Mustang 2024       | applied          | CC BY 4.0 | `File:Ford Mustang GT (S650) Washington DC Metro Area, USA.jpg`, OWS Photography (coupe) |
| Honda CR-V 2024         | sourced, pending | CC BY 4.0 | Commons, 6th generation (`RS` is the catalogue's code)                                   |
| Honda Civic Type R 2023 | sourced, pending | CC BY 4.0 | `File:Honda Civic Type R (FL5) …`                                                        |
| Toyota GR86 2022        | sourced, pending | CC0       | `File:2025 Toyota GR86 RZ.jpg` (ZN8 generation, 2025 build)                              |
| Mazda MX-5 Miata 2024   | **no match**     | —         | Commons serves only CC BY-SA for this model, which is refused                            |

The run applies one picture per pass and stops on a Wikimedia rate limit (HTTP 429) rather than
retrying into it; the pipeline is resumable per car and writes its registries after every picture,
so a second pass continues where the first stopped. The cars listed as "sourced, pending" had a
photograph accepted by the gate and are one download away from being applied.

**The 300-model / 100-image acceptance line cannot be met on this branch.** The catalogue holds
five cars; the 300-model catalogue is WP58, a different package. The pipeline reads whatever the
catalogue holds, so it scales without a change — but the count in this report is five cars, not
three hundred, and it would be dishonest to write a bigger number.

## The AI pictures

| What                                  | Before                         | After                                                    |
| ------------------------------------- | ------------------------------ | -------------------------------------------------------- |
| `apps/web/public/images/vehicles/ai/` | 5 renders × 3 sizes + manifest | deleted (15 files, one manifest)                         |
| `img-vehicle-ai-renders` record       | `not_displayed`, 5 files       | `archived`, `not_displayed`, `files: []`, deletion note  |
| `media_assets` row                    | `draft`, `not_displayed`       | `archived`, `not_displayed`, reason = owner decision     |
| Display guard                         | allowed PROJECT-GENERATED      | refuses an AI storage key outright (migration 0029)      |
| UI                                    | "illustrative render" labels   | removed (both locales), `imageIllustrative` flag removed |

The record is kept rather than deleted, the way `img-design-reference-crops` was kept: a removal
that leaves no trace is a removal someone repeats by accident.

## Licence and attribution handling

- **`licence_url` is never null.** The pipeline refuses a candidate with no licence URL; the
  registry reason carries the URL, and `docs/licenses/images.json` records `license` with it.
- **Attribution is stored for every photograph and required for CC-BY.** A CC-BY picture with no
  author credit is refused. The credit is rendered under the picture: as text inside a card (the
  slot sits in the card's own link, and a link inside a link is invalid markup) and as a link to
  the file's page on the car page.
- **Licence types are written versioned** (`CC-BY-4.0`, `CC0-1.0`). `licenceTypeFor()` used to
  write a bare `cc_by`, which the allow-list in migration 0018 does not accept, so a CC-BY
  photograph could never have been approved however well it was sourced.
- **New photographs land `not_displayed`.** The licence is recorded; the marque on the car and the
  picture itself are the owner's decision. The display guard needs an approved licence, a verifier,
  a date and a reason naming the licence, and none of those may be claimed by a script.

## Verification (local, real database)

A Postgres 16 instance was built in the sandbox (contrib `pg_trgm` and `unaccent` compiled from
source), the full migration chain applied and the seed run.

| Check                             | Result                                                                              |
| --------------------------------- | ----------------------------------------------------------------------------------- |
| `pnpm db:migrate:deploy`          | 25 migrations applied (through `0029_ai_images_not_displayed`)                      |
| AI row marked `displayed` by hand | refused by `trg_media_display_guard`: "an AI-generated picture cannot be displayed" |
| `pnpm db:rollback:test`           | PASS — up, down, up gives an identical schema (76 tables)                           |
| `pnpm db:seed`                    | 17 pictures reconciled (16 records + the licensed photograph)                       |
| `pnpm validate:image-registry`    | PASS — 17 records, database and registry agree                                      |
| `pnpm check:licenses`             | PASS — 220 asset files, 225 paths, 37 records typed                                 |
| `pnpm test:images`                | PASS — 68 tests (33 of them this package's gate)                                    |
| `pnpm typecheck`                  | PASS — all packages and every script project                                        |
| `photo-coverage.test.mjs`         | PASS — 8 tests, including "no AI-generated picture is left"                         |
| `pnpm i18n:check`                 | PASS — 1281 strings, ar/en parity                                                   |

Jobs that could not run here: the GitHub Actions container jobs (they cannot pull `postgres:16` or
`redis:7` from Docker Hub on this runner, a registry-side block that fails before the first step on
every branch including the base commit), and anything needing the Pexels or Unsplash keys, which
this repository does not have.

## Open items

1. **Display approval.** Every new photograph is `not_displayed`. Flipping one needs the owner's
   decision on the marque and the picture, then a verifier, a date and a reason naming the licence.
2. **The 300-model catalogue (WP58).** The pipeline scales; the data does not exist yet on this
   branch.
3. **`asset_licenses` has no `license_url` column.** `source_url` is NOT NULL and points at the
   record (`repo:docs/licenses/images.json`); the licence URL itself is in the row's `notes` and in
   the JSON record. A column would make the requirement structural — that is a migration, not a
   documentation fix.
4. **Dealer photographs** need `data/images/dealer-permissions.json`; it does not exist yet, so the
   first-priority source contributes nothing today. A dealer page is not a licence.
5. **The CR-V generation code in the catalogue is `RS`**, which is a trim name in some markets. The
   match used it as a generation token and landed on a 6th-generation car, which is right, but the
   code field deserves a data review in WP58.
6. **No pull request.** This environment has no GitHub credentials: the branch exists locally, was
   never pushed, and nothing was merged.

## The bundle budget has no headroom (order 062)

`apps/web/bundle-budget.json` sets the first-load ceiling for `/[locale]` at **122 kB**, which is the
value measured on the base commit: there is no headroom at all. The CC-BY credit line this package
adds to the shared picture slot put that route at **123 kB** and failed the web build (order 062,
item 3), even though the route's own chunk had grown by only 0.1 kB (16.4 → 16.5 kB) — the total
rounded over the line. It now sits at exactly **16.4 kB / 122 kB**, the base's own numbers, after the
credit was reduced to one text node (author, licence and the file's page in a single string, no
nested link) and the messages this package touched were shortened.

The fact worth recording: **any package that adds anything visible to `/[locale]` will trip this
gate**, because the ceiling equals the measurement rather than sitting above it. The next change
there needs either headroom in the budget or a per-route exception, and that is the reviewer's
decision, not a change to slip in with a feature.
