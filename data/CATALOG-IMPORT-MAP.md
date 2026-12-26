# VISION catalog → canonical dataset: conversion map

Source of the rows: the published catalog File (generation 8, revision
`filerevision-01M9HP54NC8XXD3Z1Z1WEC9R3K`), project copy at
`/downloads/vision-file/src/vehicles.json` — 63 models, 163 variants, 1699 catalog facts
(Egypt 35, Saudi Arabia 24, UAE 2, Oman 2; ten brands).

Converted with `tools/dataset/import_vision_catalog.py` against page text fetched on
2026-12-10/11. The script writes one record per (make, model, market) into
`data/vehicles/<make>/<model>.json` in the shape `data/README.md` defines, so
`tools/dataset/verify.py` and `tools/dataset/export.py` work unchanged.

## What the catalog row carries, and where each key went

| catalog key (`vehicles.json`) | dataset key | note |
| --- | --- | --- |
| `make` | `make` (slug) | `Mercedes-Benz` → `mercedes-benz` |
| `model` | `model` | file name is the model slug; `id` equals the file stem |
| `market` | `market` | مصر → Egypt, السعودية → Saudi Arabia, الإمارات → United Arab Emirates, عُمان → Oman |
| `source` | `sources[0].url` | one publisher per model; `retrieved_at` = 2026-12-10 (the catalog's `checked` date) |
| `sourceType` | `sources[0].publisher` + `publisher_type` | `Contactcars (مرجع سوق مستقل)` is recorded as an independent market reference, not an official source |
| `location` (page/table read) | not a dataset field | the per-field `evidence` line replaces it |
| `kind` | `body_style_note` | the dataset has `body_style` as a per-variant field; the catalog only has the model-level body type, so it is kept as a note instead of being asserted as a spec |
| `note` (QA note) | `catalog_note` | kept verbatim so a reader sees why a value is missing |
| `image` (AI render) | **not imported** | images are out of scope for this phase and the renders must stay in the catalog File only |
| `variants[].name` | `variants[].name` | unchanged |
| `variants[].specs[]` | `variants[].fields{}` | label → canonical field, table below |

## Label → canonical field

| catalog label | canonical field(s) | how the value is read |
| --- | --- | --- |
| المحرك | `engine_description`, and `displacement_cc` / `cylinders` when the string carries them | text kept as published; cc and cylinder count parsed out |
| القوة | `power_hp` + `power_basis` (or `power_ps` when only kW is published) | largest hp figure in the string; `combined` when the value is written as a pair (engine + e-motor) |
| العزم | `torque_nm` + `torque_basis` | first Nm figure; `combined` when written as a pair |
| ناقل الحركة | `transmission` | text kept as published |
| الدفع | `drivetrain` | text kept as published |
| الطول × العرض × الارتفاع | `length_mm`, `width_body_mm`, `height_mm` | split on × ; body width, as the source publishes it |
| قاعدة العجلات | `wheelbase_mm` | |
| الوزن بدون حمولة | `kerb_weight_kg` | |
| خزان الوقود | `fuel_tank_l` | |
| مساحة الأمتعة | `boot_capacity_l` | |
| الاستهلاك المنشور | `fuel_consumption_km_per_l` **only when the source publishes km/l** | l/100 km rows are dropped: the dataset has no field for that unit and converting would change the meaning |
| الأداء | `acceleration_0_100_kph_s`, `top_speed_kph` | |
| المقاعد | `seats` | |

## Schema fields added for this import (owner-approved 2026-12-11)

`FIELDS` in `tools/dataset/common.py` and `data/schema/fields.json` gained four optional
fields, all under the same provenance rule:

| field | from catalog label | unit |
| --- | --- | --- |
| `tyre_size` | الإطارات | none, as published (`265/65R17`) |
| `wheel_size_in` | الإطارات | inches |
| `ground_clearance_mm` | الخلوص الأرضي | mm |
| `battery_kwh` | البطارية | kWh |

Equipment lists cannot be a scalar field, so each variant may now carry
`equipment: [{value, source_url, retrieved_at, evidence}]`, one entry per feature, each
with its own provenance; `verify.py` checks them like fields. A feature enters only when a
page line carries a token from it (a Latin term or a figure), so Arabic-only wording that
has no anchor on the English page stays out and is not claimed.

A record that predates these fields lists them in `not_recorded`; nothing is asserted
about the pages for them.

## How a field earns its place

A field is written only when the fetched page text contains a line that carries the
value **and** a field keyword (for example `Power | 280 kW + 15 kW (381 hp + 20 HP)` for
`power_hp`). Lines that are image URLs, HTML attribute dumps or longer than 240
characters are rejected. Every other field is listed in `variants[].not_recorded` — the
row does not claim the page lacks it, only that this import did not establish it with a
quote.

## Result

- 63 records written, 163 variants, **1461 fields with source URL, date and evidence**.
- 4126 `not_recorded` entries across those variants.
- 17 records replace an existing repo record for the same make+model+market (see
  `data/CATALOG-MIGRATION.md`); the replaced record is recorded in that file's `history`.
- Two records landed with zero evidenced fields (`audi/a5.json`, `audi/q7.json`): both
  sources are Contactcars pages that render their spec tables client-side, so the fetched
  text carried no spec lines. They are placeholders until the pages are read another way.
