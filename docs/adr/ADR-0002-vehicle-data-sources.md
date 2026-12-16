# ADR-0002: Vehicle data comes from open sources, collected by script

**Deciders:** the owner (عبدالرحمن اشرف) for the rules of what may be shown; the supervisor for the collection method. Implemented by the engineering side.
**Related:** ADR-0013 (every collected value carries its verification fields), ADR-0007 (a price keeps the currency and date its source stated), ADR-0006 (search over the collected names).

## Status

ACCEPTED - Supervisor decision of 2026-12-12 (order 005, WP3 row 1), on the owner's 15 decisions.

## Context

The catalogue is built by hand today. Every value in it was typed from a source the project read, with the source URL and the retrieval date kept next to it (D-02-06 in `docs/DECISIONS-STAGE-02.md`), and the owner's rule since 2026-12-08 is that a value is Verified only when two independent sources agree. That rule is why the catalogue is small: 111 catalogue rows out of the 152-record research snapshot on `feat/vision-phase-a`, and 82 doubtful values held back from public view.

M0 sets the target for the next milestones at 50 brands, 500 models, 2,000 variants and 10,000 parts. Typing that by hand at the current rate is not a plan. Collection has to be automated, and automation multiplies the ways a wrong value can enter the database, so the method and the sourcing rules are decided together.

The alternatives were a paid data provider (excluded: the budget is zero), a community dataset of unknown provenance (excluded: it fails the two-source rule), and hand collection at the current rate (excluded: it does not reach the milestone target).

## Decision

1. **Three source classes are used:** the NHTSA vPIC API, manufacturer websites (official specification and price pages, Egypt and the Gulf first), and manufacturer PDFs (brochures and price lists published by the manufacturer or its authorised dealer).
2. **Every collected record keeps its provenance:** `source_url`, `source_name`, `collected_at`, and a `verification_status` of `unknown`, `possible` or `verified`. A record that has no source is not written at all; a field with no value is `null` and stays `unknown`, never a default.
3. **`verified` needs two independent sources that agree.** One source gives `possible`, whatever the source is. This is the rule the owner set on 2026-12-08 and it is not relaxed for automated collection.
4. **NHTSA vPIC is a taxonomy and US-market reference, not a market row.** vPIC describes the US market. Its brand, model and model-year identifiers may seed the catalogue's structure, but a vPIC record never becomes an Egypt, UAE or Saudi variant, and its specs are never shown as those markets' specs. Markets are never mixed.
5. **Collection respects the source.** Public pages only, no login, no paywall, a rate limit, and no circumvention of a block. A site that blocks automated access is dropped from the list, not worked around.
6. **No paid API, no paid dataset.** The budget rule of order 005 (§0.4) governs the whole pipeline.

## Consequences

- Reaching the milestone targets becomes possible without inventing values, because provenance travels with the row.
- vPIC's coverage is US-only, so it seeds names and years and nothing else. Egypt and Gulf data still comes from manufacturer sites and PDFs, which is the slow part of the pipeline and the part that needs review.
- Manufacturer sites change layout without notice; a collector that runs on a schedule will break, and the break has to fail loudly rather than write nothing.
- PDFs need a documented extraction step and a human check, because a price table read by a script is a claim the script made, not the manufacturer.
- The 82 held-back values stay held back until the two-source rule resolves them. Automated collection adds more `possible` rows before it adds `verified` ones.
- Every table that receives collected rows must carry the seven verification fields of ADR-0013, so the import path and the verification path are one design, not two.

## What this ADR does not decide

- Which manufacturer sites are in scope, in what order, and on what schedule.
- The crawler and PDF tooling, and where collection runs (CI, a local script, a worker).
- Whether US-market vPIC specifications may be shown to users anywhere on the site. This ADR allows them as taxonomy only; showing them is a product decision that has not been taken.
- Whether dealer-published prices collected from a site count as an official price. The existing rule (dealer prices only, labelled with dealer name, date and link) stands and is not extended here.

## Source

Order 005 of 2026-12-12, §3 WP3, row 1: "بيانات السيارات: مصادر مفتوحة + جمع آلي (NHTSA vPIC + مواقع مصنعين + PDFs)". The order cites the owner's file `VISION-Phase-1.txt` (15 decisions); that file is not in the repository, so the text above is the order's summary plus the repository facts it rests on: `docs/DECISIONS-STAGE-02.md` (D-02-06, seed values only from the cited document), the 2026-12-08 two-source decision recorded in `docs/reports/VISION-REVIEW.md`, and the market rule (Egypt, UAE, Saudi Arabia only; never mixed).

## Date

2026-12-12
