# ADR-0006: Search runs inside PostgreSQL, with trigram matching and an Arabic synonym dictionary

**Deciders:** the supervisor (technical method), within the owner's zero-budget rule and his requirement that Arabic search work.
**Related:** ADR-0002 (the names being searched come from collection), ADR-0011 (brand and model names stay Latin in the Arabic interface, which is why the search has to cross scripts).

## Status

ACCEPTED - Supervisor decision of 2026-12-12 (order 005, WP3 row 5), on the owner's 15 decisions.

## Context

Search today is `ILIKE` over brand, model and trim names in `apps/api/src/vehicles/vehicles.service.ts` (around line 216). It works for a Latin fragment and nothing else: no index, no accent handling, no tolerance for a missing letter, and no path from an Arabic query to a Latin name. The comment in the file says so: "ILIKE keeps 'civic' finding 'Civic Type R' without a search index."

Two facts make this a design decision rather than a bug fix:

1. The interface is Arabic by default and brand and model names stay in Latin script (ADR-0011, `docs/i18n/automotive-glossary.md`). A visitor typing مرسيدس or بي ام دبليو is searching for a string that does not exist in the column.
2. Arabic search was already named as a blocker: the catalogue work on `feat/vision-phase-a` (PR #86) was paused until Arabic search, market coverage and data quality were settled.

A hosted search service (Algolia, Typesense Cloud, Meilisearch Cloud) was rejected on cost; an external full-text service run by the project was rejected as another service to operate for a dataset this small.

## Decision

1. **Search stays in PostgreSQL.** No search service, no external index, no paid tier.
2. **`pg_trgm` with GIN indexes** on the searched name columns (brands, models, variants, parts), so a partial or slightly misspelt Latin query matches.
3. **`unaccent`** normalisation on the same columns, so a name typed with or without a diacritic or a case difference matches.
4. **An Arabic synonym dictionary**, maintained as data in the repository, mapping Arabic queries and transliterations to the canonical Latin name (مرسيدس to Mercedes-Benz, بي ام دبليو to BMW), and common Arabic automotive words to their canonical form. The dictionary is reviewed like any other sourced data, and a mapping that is not confirmed is marked as such rather than guessed.
5. **Both directions must work:** an Arabic query finds the Latin name, and a Latin query finds the record whose Arabic name is filled.
6. **The extensions are enabled by migration,** and a database without them fails the build rather than degrading silently.

## Consequences

- One database does search, filters and market scoping, so a result set never has to be reconciled between two systems.
- `pg_trgm` indexes cost disk and write time; on Neon's 1 GB free tier the index set has to be measured before it is widened to every text column.
- The synonym dictionary becomes a maintained artefact with its own review. It is the only part of search that cannot be derived from the data, and it is where an invented mapping would do real damage.
- Ranking stays simple at first: trigram similarity plus exact-prefix preference. A better ranker is later work, not a silent improvement.
- Arabic search remains a blocker for the catalogue PR until this ships; this ADR does not unblock that PR by itself.

## What this ADR does not decide

- The ranking formula, and whether a typo tolerance threshold is exposed.
- Which Arabic words and transliterations enter the dictionary first.
- Whether parts are searchable in M0 or only after WP4's schema lands.

## Source

Order 005 of 2026-12-12, §3 WP3 row 5 ("البحث: PostgreSQL + pg_trgm + unaccent + قاموس مرادفات عربي"). Repository facts: `apps/api/src/vehicles/vehicles.service.ts` (the ILIKE search), `docs/i18n/automotive-glossary.md` (Latin terms inside Arabic strings), and the pause on the catalogue PR recorded in the programme notes. The owner's file `VISION-Phase-1.txt` is cited by the order and is not in the repository.

## Date

2026-12-12
