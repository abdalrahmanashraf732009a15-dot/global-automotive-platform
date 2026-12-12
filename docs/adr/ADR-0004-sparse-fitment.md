# ADR-0004: Part fitment is sparse, in three tables, at three levels of certainty

**Deciders:** the supervisor (data model), within the owner's rule that a fitment claim needs evidence.
**Related:** ADR-0013 (the verification fields every fitment row carries), ADR-0002 (where parts and vehicles are collected from), ADR-0016 (the review queue that moves a fitment from possible to verified).

## Status

ACCEPTED - Supervisor decision of 2026-12-12 (order 005, WP3 row 3), on the owner's 15 decisions.

## Context

The catalogue plans 10,000 parts and 2,000 variants. A dense compatibility matrix over both is 20 million pairs, most of which nobody has ever checked. Filling it would mean inventing fitments, which the governing rules forbid in two places: order 005 §0.9 ("ممنوع ادعاء توافق قطعة بدون دليل. possible مش verified") and the owner's standing rule that a value without a source is `null` with `verification_status: unknown`.

The alternative - one table with a free-text "fits" column - was rejected because it cannot be queried, cannot be verified per pair, and silently merges "we checked and it does not fit" with "we never checked".

## Decision

1. **Three tables.** `parts` (the part itself: category, subcategory, manufacturer, description), `part_numbers` (every number the part is sold under: `oem`, `aftermarket`, `cross_reference`, unique on part, number and manufacturer), and `fitments` (one row per part and variant pair that has been checked).
2. **Three levels.** `fitments.fitment_status` is `verified`, `possible` or `unknown`. `verified` needs a source that states the fitment; `possible` is a claim the project has not confirmed; `unknown` is a row that exists but carries no conclusion yet.
3. **Absence is not incompatibility.** A pair with no `fitments` row means nobody has checked. The product may not render that as "does not fit", and no filter may exclude a part on the strength of a missing row.
4. **One row per pair.** `UNIQUE (part_id, variant_id)`, with `source_url`, `source_name` and `verified_at` on the row. A part that fits two variants gets two rows; there is no range or wildcard fitment in M0.
5. **`possible` is never presented as `verified`.** The UI has to distinguish the two in both languages, and the API returns the status rather than a boolean.

## Consequences

- The model is cheap to populate and honest about what it does not know: ten thousand parts can exist with zero fitment rows and the catalogue is still correct.
- Coverage will look thin for a long time. That is the intended cost: a sparse table that tells the truth beats a full one that lies.
- Searching by part number needs its own index (`idx_parts_part_number`, and `part_numbers.number`), because users arrive with a number, not a category.
- Every verification is per pair, so the review workload scales with pairs, not parts. The queue and the role that works it come from ADR-0013 and ADR-0016.
- The fitment tables arrive with WP4's schema (`2026121201_0010_unified_schema.sql`) and must not disturb the 111 existing catalogue rows or the constraints of migrations 0003, 0005 and 0008, which govern `vehicle_configurations`.

## What this ADR does not decide

- Which parts and which variants are seeded first.
- Whether a fitment can ever be derived (for example from a shared platform code) rather than read from a source. Today: no.
- The wording of the two certainty levels in the Arabic interface.

## Source

Order 005 of 2026-12-12, §3 WP3 row 3 ("قطع الغيار: Sparse Fitment (3 جداول، 3 مستويات توافق)"), §0.9, and the schema sketch in §4 WP4 (tables 5, 6 and 7). The owner's file `VISION-Phase-1.txt` is cited by the order and is not in the repository.

## Date

2026-12-12
