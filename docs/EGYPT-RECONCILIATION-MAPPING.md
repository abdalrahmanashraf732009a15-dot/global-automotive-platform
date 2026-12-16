# Egypt reconciliation mapping (PR #235 vs the vision catalogue)

Prepared 2026-12-16. Nothing in this file changes the catalogue or the database: it is the mapping the reconciliation will follow once `feat/m2-wp-egypt-catalogue` (PR #235) merges.

## Source of truth

PR #235's models layer is the source of truth for which Egyptian models exist and for the dealer's name of each. The vision catalogue's per-trim spec and equipment layer feeds the database; the published File becomes presentation over the data, not a second inventory.

## Counts

- Vision catalogue Egypt rows: **83**
- PR #235 Egypt models: **123** across 19 brands
- Matched: **33** (32 identical after dropping dealer prefixes New / All-New / MG- / all-caps, plus one name variant: `audi-a3-eg` is "A3 Sedan" here and "A3" there)
- Vision rows with no counterpart: **50**
- Their models with no vision counterpart (work queue): **90**

Per-row detail: `docs/egypt-model-mapping.csv` (columns `my_id, my_make, my_model, their_brand, their_name, bucket`; bucket is `matched`, `mine_only` or `theirs_only`).

## Documented exception: BMW and Mercedes-Benz Egypt

PR #235's 19 brands do not include BMW Egypt or Mercedes-Benz Egypt, so the list has no counterpart for 41 vision rows (BMW 22, Mercedes-Benz 19). Owner decision 2026-12-16: those rows **stay in the catalogue as a documented exception** and are not dropped by the reconciliation. The proper fix is a follow-up package that adds the two brands' Egyptian pages to their source set; the vision rows are the starting point for it and are re-verified against the dealer pages, not copied.

Both dealers publish no equipment lists in Egypt, so those rows carry specs without equipment, which is already recorded in the vision catalogue's audit log.

## Generation rule

Owner decision 2026-12-16, and it is general rather than limited to MG5 and ZS: every generation that was sold in the market keeps its own row. One row per generation, the current one is not privileged over the older one, and neither is a duplicate of the other as long as they are genuinely different cars, because someone searching for the car they own should find it.

Worked example: `mg5` and `zs` (older generation) stay as their own rows, and `mg5-new-eg` and `mg-zs-all-new-eg` are the rows that map to the dealer's "New MG5" and "All-New MG ZS".

## Work queue: the 90 models they have and we do not

77 sit in 12 brands the vision catalogue does not cover in Egypt at all: Hyundai 12, Kia 11, Suzuki 9, BYD 7, Changan 7, Volkswagen 7, Renault 6, Haval 5, Fiat 4, Peugeot 4, Honda 3, KGM 2.

13 are extra models in brands we do have: Toyota 7 (Corolla, RAV4, Fortuner, Hilux, Land Cruiser Prado, ACE, Coaster), Chevrolet 3 (Captiva EV, SPARK EUV, T-SERIES), Nissan Magnite, Audi A6, Mitsubishi Outlander Sport.

Each queue entry takes their dealer naming, with the per-trim spec and equipment layer on top. Adding a catalogue row still needs a reviewed AI image, and image generation is paused by the owner, so queue work is source and spec gathering until that pause lifts.

## Also unresolved (needs the owner, not the merge)

- Their rows are all `unverified` in #235; the per-trim layer can confirm many of them once the merge lands.
