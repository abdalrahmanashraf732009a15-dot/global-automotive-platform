# Catalogue reconciliation — report only

Read at **2026-12-26T01:43:00Z** out of git objects at pinned commits.

This generator does **no working-tree read** and **no data write**: every byte it reports comes from
`git show <commit>:<path>`, and it writes nothing except the two output files below.

## The rule that governs this report

`data/published.json` is **absent** at every commit read. So "published" is **not established**,
and nothing is substituted for it. `apps/web/src/data/cars-pass.json` is reported as what it is —
a web data file — and is **not** a fallback for it.

## Commits read

| ref                      | commit                                     | data tree                                  | data/ entries | data/published.json | data/vehicles/*.json |
| ------------------------ | ------------------------------------------ | ------------------------------------------ | ------------- | ------------------- | -------------------- |
| `chore/data-gap`         | `0c5eba649121c8be36de339719d1e28b94107459` | `d8c1ffb669f029bd9c75cfac254d5c53318be2f9` | 194           | **absent**          | 133                  |
| `data/vision-catalog-63` | `98926adc04e7183024a4e1a4325ab5b3484f09cf` | `68eb452229cc3ee0d2f65958840aa62ecd887c71` | 168           | **absent**          | 143                  |
| `feat/vision-phase-a`    | `3d422824f938cb8c784623f5d1a462e351e12630` | `08fada25dbe5043be87ad74aa35f34c61916c45b` | 94            | **absent**          | 35                   |
| `main`                   | `1a711f9a4e3fb3b770d6b284b5463dd38f81d9f7` | `e853d57256152190595a7c611accc9d3ebb72ee7` | 86            | **absent**          | 35                   |

Absence is read from a confirmed listing: `git ls-tree -r --name-only <commit> -- data/published.json, after a non-empty listing of data/`.

## Raw data branch

`chore/data-gap` @ `0c5eba649121c8be36de339719d1e28b94107459`

| measure                        | value                                                              |
| ------------------------------ | ------------------------------------------------------------------ |
| JSON files                     | **133**                                                            |
| bytes                          | 2013512                                                            |
| unreadable files               | 0                                                                  |
| distinct makes                 | **10**                                                             |
| distinct models (make, model)  | **125**                                                            |
| distinct (make, model, market) | **133**                                                            |
| directory digest               | `79d17fd0713356a7e52fabb2779e6aaf4c8d26c3242609ef0871c9364f3b00e1` |

Digest method: sha256 over the concatenation of "<path relative to data/vehicles>\0<sha256 of file bytes>\n" for every file, ascending path order.

Makes: `audi`, `bmw`, `chery`, `chevrolet`, `lexus`, `mercedes benz`, `mg`, `mitsubishi`, `nissan`, `toyota`.

Market uniqueness: every (make, model, market) triple is unique across the files read (133 triples across 133 files).

## Versions and trims

Definition: one variant object inside a model file, as the data stores it (variants[]); a trim, not a generation.

Generations: **not countable from this schema or these commits** — no generation or version identifier exists in data/schema/fields.json or in the model files read; variants[] are trims, not generations. They are not substituted by variants.

| measure                                       | value                                                             |
| --------------------------------------------- | ----------------------------------------------------------------- |
| variants (versions/trims)                     | **304**                                                           |
| model-market files with one variant           | 72                                                                |
| model-market files with more than one variant | 61                                                                |
| counted over                                  | model-market files (the unit the loop walks), not distinct models |
| variants-per-model histogram                  | 1:72 · 2:24 · 3:15 · 4:7 · 5:4 · 6:2 · 7:1 · 8:2 · 9:5 · 11:1     |

## Field coverage

Denominator: variants (see versions.variants_total). Field names are the ones `data/schema/fields.json` lists.

| field                | variants with a value | variants | ratio |
| -------------------- | --------------------- | -------- | ----- |
| `body_style`         | 11                    | 304      | 3.6%  |
| `fuel_type`          | 82                    | 304      | 27.0% |
| `transmission`       | 252                   | 304      | 82.9% |
| `engine_description` | 164                   | 304      | 53.9% |

| make            | variants | `body_style` | `fuel_type` | `transmission` | `engine_description` | model files with `sources[]` | variants fully sourced |
| --------------- | -------- | ------------ | ----------- | -------------- | -------------------- | ---------------------------- | ---------------------- |
| `audi`          | 8        | 2/8          | 3/8         | 8/8            | 6/8                  | 8/8                          | 8/8                    |
| `bmw`           | 29       | 1/29         | 1/29        | 21/29          | 22/29                | 24/24                        | 29/29                  |
| `chery`         | 10       | 0/10         | 0/10        | 9/10           | 2/10                 | 9/9                          | 10/10                  |
| `chevrolet`     | 7        | 0/7          | 0/7         | 7/7            | 5/7                  | 4/4                          | 7/7                    |
| `lexus`         | 23       | 0/23         | 0/23        | 12/23          | 0/23                 | 7/7                          | 23/23                  |
| `mercedes benz` | 21       | 0/21         | 1/21        | 17/21          | 16/21                | 20/20                        | 21/21                  |
| `mg`            | 27       | 8/27         | 8/27        | 25/27          | 8/27                 | 16/16                        | 27/27                  |
| `mitsubishi`    | 33       | 0/33         | 18/33       | 29/33          | 25/33                | 11/11                        | 33/33                  |
| `nissan`        | 39       | 0/39         | 1/39        | 18/39          | 18/39                | 13/13                        | 39/39                  |
| `toyota`        | 107      | 0/107        | 50/107      | 106/107        | 62/107               | 21/21                        | 107/107                |

Model level: `body_style_note` present on 103/133 model files; `sources[]` present on 133/133.

Variant level: 304 of 304 variants carry fields, and 304 of those carry a `source_url` on every field.

Source wording: presence of a source_url is not evidence that the source supports the value; this report measures presence only.

### Marked by the data itself

not_recorded, most frequent: `electrification` 298 · `battery_kwh` 288 · `price_currency` 275 · `price_max` 275 · `price_min` 275 · `width_with_mirrors_mm` 275 · `torque_front_nm` 270 · `torque_rear_nm` 270 · `body_style` 266 · `power_ps` 263.

unavailable, most frequent: `body_style` 27 · `price_currency` 27 · `price_max` 27 · `price_min` 27 · `torque_front_nm` 27 · `torque_rear_nm` 27 · `power_ps` 25 · `wheelbase_mm` 25 · `displacement_cc` 24 · `width_with_mirrors_mm` 24.

These are the variant-level not_recorded / unavailable lists the data itself carries. A field absent from both lists and from fields is not claimed to be either.

## Schema

`data/schema/fields.json` @ `0c5eba649121c8be36de339719d1e28b94107459` — 38 fields, sha256 `ff95737087c250e3…`. Coverage fields present in the schema: `body_style`, `fuel_type`, `transmission`, `engine_description`.

## Frozen catalogue file

| ref                      | commit                                     | models      | threshold | generated_at             | sha256              |
| ------------------------ | ------------------------------------------ | ----------- | --------- | ------------------------ | ------------------- |
| `chore/data-gap`         | `0c5eba649121c8be36de339719d1e28b94107459` | **0**       | 70        | 2026-12-16T21:23:55.648Z | `0f9232b5ef6a6147…` |
| `data/vision-catalog-63` | `98926adc04e7183024a4e1a4325ab5b3484f09cf` | file absent | —         | —                        | —                   |
| `feat/vision-phase-a`    | `3d422824f938cb8c784623f5d1a462e351e12630` | **0**       | 70        | 2026-12-16T21:23:55.648Z | `0f9232b5ef6a6147…` |
| `main`                   | `1a711f9a4e3fb3b770d6b284b5463dd38f81d9f7` | **0**       | 70        | 2026-12-16T21:23:55.648Z | `0f9232b5ef6a6147…` |

## cars-pass.json

`apps/web/src/data/cars-pass.json` @ `3d422824f938cb8c784623f5d1a462e351e12630` — web data file. Not a published snapshot; it is not substituted for data/published.json.

| measure                   | value                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| bytes                     | 1013003                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| sha256                    | `398e31d3b744eb91f857dc90534327b0e8319a575e125035ddc2ab2dc6acf4ed`                                                                                                                                                                                                                                                                                                                                                                                                                            |
| rows                      | **152**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| distinct models           | **139**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| distinct makes            | **28**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| catalogue_count           | **111**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| complete / draft / priced | 101 / 41 / 28                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| generated_from            | `cars-batch-1..12.json`                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| gate                      | owner card gate (final, 2026-12-10 02:28): model year written inside an official manufacturer document + manufacturer source + a power figure (any unit) + engine identity. seats/drivetrain/transmission/weight/dimensions/doors/0-100/top speed may be null and render as '-'. kW power stored as power_kw/power_unit, hp mirrored in power_hp_display (pipeline/power.py). Prices: price/price_currency/price_market/price_type/price_source_date + sources.price, no currency conversion. |

## The gap, both directions

Key: asciiKey(make) + asciiKey(model), compared for counting only — not an id binding.

| measure                              | value   |
| ------------------------------------ | ------- |
| models present in both               | 36      |
| models in raw, absent from cars-pass | **89**  |
| models in cars-pass, absent from raw | **103** |

The two directions run opposite ways, so adding 13 models does not reconcile them.

## The number 120

Unbound. The number 120 is not bound to any source read for this report, and no candidate is asserted. The measures that do exist are listed above; none of them is offered as an explanation for 120.

## Independent reference data

| file                                                       | sha256              | internal date            |
| ---------------------------------------------------------- | ------------------- | ------------------------ |
| `data/VALIDATION-BASELINE.json`                            | `0978ef3fbd077f19…` | —                        |
| `data/ROW-COUNT-STAGES.json`                               | `d2ba92dc54dea653…` | —                        |
| `data/PUBLISHER-OPERATOR.json`                             | `27b3ecb416673612…` | 2026-12-04               |
| `data/MODEL-YEAR-SOURCES.json`                             | `18c8b7dfe75f39b4…` | 2026-12-04               |
| `data/SECOND-SOURCES.json`                                 | `e3133c9f4e7308f3…` | 2026-12-04               |
| `data/models/egypt-dealer-catalogue-names-2026-12-17.json` | `9e9fbeebf9177c20…` | —                        |
| `data/models/egypt-demand-500.json`                        | `20a5927c1fb32c3c…` | 2026-12-17               |
| `data/models/egypt-ten.json`                               | `80840b373c2baa73…` | 2026-12-16T13:26:15.388Z |
| `data/models/rejections.json`                              | `bfbf8e30b26748fb…` | 2026-12-16T21:23:55.648Z |
| `data/models/reviews.json`                                 | `9fb6b44a8fc3d577…` | —                        |

## Exports

| file                        | sha256              | retrieved_at | generated_from         |
| --------------------------- | ------------------- | ------------ | ---------------------- |
| `data/export/dataset.json`  | `96db6418e2089c73…` | 2026-12-04   | data/vehicles/_/_.json |
| `data/export/coverage.json` | `2a9032bbd8aab7ae…` | 2026-12-04   | —                      |

## How to regenerate

**Reproduction is two commands, not one:** the generator, then Prettier at the pinned version. The generator alone
does not produce the committed bytes.

```
# 1. the generator
node scripts/reports/catalogue-report.mjs docs/reports

# 2. prove the Prettier version, then format with it
prettier --version   # must print 3.10.2
prettier --write --config .prettierrc.json docs/reports/catalogue-report-2026-12-26.json docs/reports/catalogue-report-2026-12-26.md
```

- **Which executable produced these bytes:** the repository had no `node_modules` in the environment used, so the command actually run was `node /usr/lib/node_modules/prettier/bin/prettier.cjs --write --config .prettierrc.json <the two files>`, a global install of Prettier `3.10.2`. `prettier --version` is the check that whatever resolves on your PATH is that version before it writes.
- **Version range:** `3.10.2` satisfies the repository range `^3.4.2`. A different Prettier major can reflow the Markdown and change its bytes.
- **No install is required or implied:** the generator itself has no dependencies, and the Prettier step uses an executable that is already present.
- **Requires** these four commits in the local object store, nothing else:
  - `chore/data-gap` `0c5eba649121c8be36de339719d1e28b94107459`
  - `data/vision-catalog-63` `98926adc04e7183024a4e1a4325ab5b3484f09cf`
  - `feat/vision-phase-a` `3d422824f938cb8c784623f5d1a462e351e12630`
  - `main` `1a711f9a4e3fb3b770d6b284b5463dd38f81d9f7`
- **Writes** exactly two files in `outDir`: `catalogue-report-2026-12-26.json` and `catalogue-report-2026-12-26.md`.
- **Deterministic:** `read_at` is a constant, and nothing is taken from the clock, so a second run is byte-identical.
- **No lazy fetch:** every git subprocess runs with `GIT_NO_LAZY_FETCH=1` and `GIT_TERMINAL_PROMPT=0`, so a missing object cannot be fetched over the network.
- **Repeat test:** the two commands, twice, into two directories, then compare all three copies. `prettier` here is the executable already checked to be 3.10.2:
  ```
  prettier --version   # 3.10.2
  for d in /tmp/rep-a /tmp/rep-b; do
    node scripts/reports/catalogue-report.mjs "$d"
    prettier --write --config .prettierrc.json "$d"/catalogue-report-2026-12-26.json "$d"/catalogue-report-2026-12-26.md
  done
  sha256sum /tmp/rep-a/* /tmp/rep-b/* docs/reports/catalogue-report-2026-12-26.*
  ```
- **Missing-object test:** the generator refuses to run, and exits 2, when a pinned commit is absent:
  ```
  CATALOGUE_REPORT_PROBE_REF=0000000000000000000000000000000000000000 \
    node scripts/reports/catalogue-report.mjs /tmp/rep-x
  echo $?   # 2
  ```
- It never fetches. A missing commit is a refusal, not a reason to reach the network.

## What this report does not do

- It does not read the working tree, and it does not write anything under `data/` or `apps/web/src/data/`.
- It does not assert a published catalogue.
- It does not rank candidates for the number 120.
