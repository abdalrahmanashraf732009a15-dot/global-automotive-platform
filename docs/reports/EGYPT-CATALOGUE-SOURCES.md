# Egyptian catalogue — source discovery and the models layer

Package: Egyptian models into the database, US-market direction stopped.
Branch: `feat/m2-wp-egypt-catalogue-manifest`, based on `feat/vision-phase-a`. PR against it.
Read on: 2026-12-16 (every `retrieved_at` in `data/egypt/sources.json` is this date).
Dataset: **123 models, 19 brands, 34 sources**. Nothing here is verified: every row is
`unverified` until a person checks it.

## 1. How the sources were found and read

1. For each brand sold in Egypt, the brand's Egyptian site or its Egyptian distributor's site
   was located by search, then fetched and read. A site was used only after its model page
   was actually fetched and its model names read out of the page text.
2. Every page was fetched once, on 2026-12-16, and the text it returned was kept as a snapshot
   with a header naming the url and the date. The snapshots are held **outside this repository**:
   `data/egypt/sources.json` records each one's SHA-256, byte count and line count, and each model
   row's `evidence` names the line its name was read at. The repository carries no page text.
   `validate-egypt.mjs --verify-snapshots DIR` re-hashes the external copies against the manifest
   and requires each name to appear on the line its anchor names, so the dataset is audited
   against the exact file it was read from and a name cannot be typed in from memory.
3. **What the evidence points at, row by row:** 108 of the 123 rows anchor to a heading the
   page prints for that model (Nissan's range page heads each model; Chery's model page heads
   each model's specs block). 13 anchor to a plain line of the page that names the model inside
   a longer sentence (Honda's model pages, Audi's and Peugeot's own range lists). 2 anchor to
   the page title, because the page publishes nothing else: Toyota's Fortuner and Coaster pages
   are client-rendered shells whose extracted text is the title twice over. The 12 rows without
   a heading are not a gap in the reading, they are the shape of those three pages: Audi's range
   page is a bare list of names each followed by a variant count, Peugeot's is a navigation
   list, and Toyota's two pages are the shells above. Nothing was invented to fill the gap; the
   row points at the line the page actually shows, and the line number is checkable against the
   external snapshot whose hash the manifest records.
4. `robots.txt` was fetched for every domain and read before deciding whether to use the
   site. One site (Geely) refuses AI agents and was dropped; see §4.
5. No dealer price list, brochure PDF or spec sheet was parsed for this package: the models
   layer needs the model name and the fact that the model is sold, not its numbers. Those
   documents are the input for the generations and specs packages.

## 2. What each brand yields

| Brand       | Page read                                                 | Models | Parseable how                                                 |
| ----------- | --------------------------------------------------------- | ------ | ------------------------------------------------------------- |
| Toyota      | `toyota.com.eg/en/models/<model>` (7 pages)               | 7      | one page per model family; the name is the page's own heading |
| Nissan      | `en.nissan.com.eg/vehicles/new.html`                      | 9      | model headings on the range page                              |
| Hyundai     | `hyundai-egypt.net/hyundai-models/`                       | 12     | model headings on the range page                              |
| Kia         | `www.kia.com.eg/`                                         | 11     | model headings + price line per model                         |
| Chevrolet   | `www.chevroletarabia.com/eg-en/cars.html`                 | 5      | model headings on the range page                              |
| MG          | `www.mgmotor.com.eg/buying-guide/`                        | 10     | model headings + engine/price line per model                  |
| Suzuki      | `suzukiegypt.net/passenger/`                              | 9      | model headings on the passenger range page                    |
| Mitsubishi  | `www.mitsubishimotors-eg.com/en/cars`                     | 4      | "Our Range" model headings                                    |
| Haval (GWM) | `greatwall.eg/en/`                                        | 5      | model headings on the range page                              |
| Volkswagen  | `www.vw-eg.com/Volkswage-car-models/`                     | 7      | model headings, incl. two commercial vehicles                 |
| BYD         | `www.byd-egypt.com/`                                      | 7      | model headings on the range page                              |
| KGM         | `www.kgmegypt.com/`                                       | 2      | model headings                                                |
| Renault     | `www.renault.com.eg/`                                     | 6      | model headings + "starting from" price                        |
| Audi        | `www.audi-eg.com/en/models/`                              | 6      | model names as plain lines, with a variant count per line     |
| Peugeot     | `www.peugeot-eg.com/en/help-me-choose/peugeot-range.html` | 4      | the range page's own model nav                                |
| Changan     | `changan.com.eg/en/landing/`                              | 7      | model headings on the range page                              |
| Honda       | `hondaegypt.com.eg/cars/<model>/<id>` (3 pages)           | 3      | one page per model; the name is in the page title             |
| Fiat        | `www.fiat.com.eg/en/` + 3 model pages                     | 4      | one page per model; the name is the page's own heading        |
| Chery       | `www.chery-eg.com/en/car/<model>` (5 pages)               | 5      | one page per model; the name is in the page title             |

**123 models in total.** Every one is in `data/egypt/models/<brand>.json` with its source and
evidence line.

### Machine-readable or parseable catalogues

- **Best (a machine-readable index exists):** Kia, BYD, Suzuki, Mitsubishi, Renault, Audi,
  Fiat, Peugeot and Škoda publish a `sitemap.xml` that enumerates model pages. Kia, Suzuki
  and Mitsubishi also publish the model list on the page itself, which is what was used.
- **Good (server-rendered range page, model names in the HTML):** Nissan, Hyundai, Chevrolet,
  MG, Haval, Volkswagen, Changan, KGM, Toyota, Honda, Chery. These are the ones a scheduled
  refresh can re-read without a browser.
- **Client-rendered (the HTML carries no model names):** Mercedes-Benz Egypt, Lexus Egypt,
  Jeep Egypt. `web_fetch` returns the shell; a browser would be needed. Not used.

## 3. What each source's terms allow

Every page used is a dealer or distributor publication with **no licence granting reuse**. The
reading recorded for all 34 sources is `proprietary-source` — the same reading the seed records
for its manufacturer documents (`packages/db/seed/vehicles.json`). The repository keeps **no page
text, no price and no HTML**: for each page it holds the URL, the retrieval date, a SHA-256 of the
page-text snapshot with its byte and line count, and the line numbers the facts were read at. The
snapshots themselves stay outside the repository and are **not redistributed, published or
served**; no image or logo is copied. Only the model name the page prints, and the fact that the
model is sold in Egypt, are used as data, and the publisher is cited as the source on every row
that comes from it. `robots.txt` was read per domain:

| Domain                                     | `robots.txt` on 2026-12-16                                                                     | Reading                                                   |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| toyota.com.eg                              | `User-agent: *` (no disallow) + sitemap                                                        | crawlable                                                 |
| en.nissan.com.eg                           | disallows internal `_jcr_content` paths only                                                   | crawlable                                                 |
| kia.com.eg                                 | disallows `/admin/`, `/login` only                                                             | crawlable                                                 |
| chevroletarabia.com                        | disallows internal `_rss`, dealer-locator paths                                                | crawlable                                                 |
| mgmotor.com.eg                             | WordPress standard (wc-logs, uploads, cart query strings)                                      | crawlable                                                 |
| suzukiegypt.net                            | WordPress standard (`/wp-admin/`)                                                              | crawlable                                                 |
| mitsubishimotors-eg.com                    | `Disallow:` (empty)                                                                            | crawlable                                                 |
| byd-egypt.com                              | `Allow: /` + sitemaps                                                                          | crawlable                                                 |
| kgmegypt.com                               | no disallow + sitemap                                                                          | crawlable                                                 |
| renault.com.eg                             | `Disallow:` (empty)                                                                            | crawlable                                                 |
| audi-eg.com                                | disallows `/userinfo/` only                                                                    | crawlable                                                 |
| peugeot-eg.com                             | disallows internal partials/api paths                                                          | crawlable                                                 |
| fiat.com.eg                                | disallows form-pdf path only                                                                   | crawlable                                                 |
| hondaegypt.com.eg                          | `Disallow:` (empty)                                                                            | crawlable                                                 |
| geely.com.eg                               | **disallows GPTBot, ClaudeBot, CCBot, Google-Extended, Applebot-Extended, meta-externalagent** | **not used**                                              |
| hyundai-egypt.net                          | HTTP 403 to the robots request                                                                 | no guidance retrievable; pages read as a public catalogue |
| greatwall.eg, changan.com.eg, chery-eg.com | robots request failed (no response)                                                            | no guidance retrievable; pages read as a public catalogue |
| vw-eg.com                                  | no `robots.txt` (404)                                                                          | no guidance published                                     |

Geely Egypt is the one site that publishes a clean, parseable catalogue and that was
nevertheless **not** used: its `robots.txt` refuses AI agents by name. The five Geely models
would otherwise have been the easiest read of the set.

## 4. What could not be sourced, and why

| Brand                                | Why it is not in this package                                                                                                                                                                                                                       |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Geely                                | `robots.txt` disallows ClaudeBot and other AI agents (`www.geely.com.eg/robots.txt`, read 2026-12-16).                                                                                                                                              |
| Mercedes-Benz Egypt                  | Model overview is client-rendered; the fetched text holds no model names.                                                                                                                                                                           |
| Lexus Egypt                          | Model list lives in the showroom app; the fetched page is a template shell (`{{car.name}}`).                                                                                                                                                        |
| Jeep Egypt                           | Homepage and `/suvs.html` return shell text with no model list (404 on the suvs path).                                                                                                                                                              |
| Citroën Egypt                        | Range page returned an infrastructure error on every attempt.                                                                                                                                                                                       |
| Opel Egypt                           | The range page 404s; the site's model pages (Corsa, Mokka, Frontera) exist but were not read this pass.                                                                                                                                             |
| Škoda Egypt                          | Only the sitemap enumerates model URLs; no model page was read, so no name was recorded from the dealer's own wording.                                                                                                                              |
| BMW Egypt                            | The all-models page publishes **trim-level** names ("BMW 320i Sedan", "BMW X5 M60i xDrive", 25 of them), not model families. Importing them as models would put trims in the models layer; the family mapping belongs with the generations package. |
| Chinese brands not checked this pass | Jetour, Exeed, BAIC, Maxus, JAC, Soueast, Forthing, Dongfeng, Karry, DFSK.                                                                                                                                                                          |
| Others not checked this pass         | Isuzu, Subaru, SEAT, Volvo, Land Rover, Mini, Dodge, RAM, Fuso, Iveco.                                                                                                                                                                              |

Two smaller gaps inside the brands that are included:

- **Toyota** publishes a page per model family; `toyota.com.eg/en/models` (a range index) does
  not exist. The 7 families read are the ones with a current model page. The site still links
  brochures for C-HR and Belta, which have no current model page, so they are not here.
- **Toyota ACE**: the model page's body says "Toyota ACE" (which is the evidence recorded) while
  its `<title>` says "Toyota HiAce". The dealer's own two names disagree; the body text is
  recorded and the conflict is left for the dealer to settle rather than picked by us.

## 5. What the rows deliberately do not carry

- **`body_style` is NULL on all 123 rows.** No range page publishes a body style per model
  (Kia's filter chips say SUV/MPV/EV/Sedan/PBV but do not map them to models). A value nobody
  published is not written.
- **No prices, no engines, no years, no trims, no generations.** Those belong to the next two
  packages. No price is recorded anywhere in this repository, not even where the dealer prints
  one on the page that was read: a price is a configuration fact, and prices stay outside the
  repository with the snapshots.
- **Names are the dealer's wording, untouched:** `The Sportage`, `The K4` (Kia), `ALL-NEW
PATROL`, `NAVARA SINGLE CAB` (Nissan), `New MG5`, `All-New MG ZS` (MG), `New H6`, `Jolion
Facelift` (Haval), `EADO Plus` and `EADO` (Changan, two distinct entries), `500x` (Fiat, as
  printed), `CRV` (Honda, as its page title prints it).

## 6. How it lands in the database

- `packages/db/migrations/0031_vehicle_models_provenance.sql` puts `source_id`,
  `verification_status`, `verified_by` and `verified_at` on `vehicle_models`, with 0024/0026's
  constraints (`verified` needs a reviewer and a date; a level above `unverified` needs a
  source) and the existing `verification_status_audit()` trigger. Nothing is marked verified.
- `packages/db/scripts/import-egypt-catalogue.mjs` writes the dataset: one `data_sources` row
  per page (with the `proprietary-source` licence record), the manufacturer and brand reused
  where they already exist, one `vehicle_models` row per model at `status = 'draft'`,
  `verification_status = 'unverified'`, `source_id` set, plus a provenance row in `audit_logs`
  naming the same source. It is idempotent: a second run inserts nothing.
- `scripts/ingestion/egypt/validate-egypt.mjs` is the gate, in the Database job: files first
  (no page text, HTML or price in the tree; no source, no anchor, no row), then `--import-check`
  (import twice, then read the rows back: `source_id` set, `unverified`, `draft`, no generation
  attached). `--verify-snapshots DIR` re-hashes the external snapshot store against the manifest
  and checks every name against the line its anchor names; it runs wherever the snapshots are
  held, and CI needs no snapshot to be green.
- Generations attach later by `generations.model_id`; nothing in this package has to change
  for that, and `--import-check` asserts no generation exists yet.

Counts on the built database (local run of the migrations and the importer): 123 models,
19 manufacturers, 19 brands, 34 data sources, 0 models without a source, 0 generations,
123 provenance rows in `audit_logs`.
