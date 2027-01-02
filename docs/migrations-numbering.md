# Migration numbering

Every migration number in this repository is reserved before it is written. Two branches that both
claim the same number cannot both merge: the second one to arrive renumbers, and renumbers before it
is reviewed, not after.

This file is the register. Order 022 fixed the reservations below; order 016 fixed the rule that a
new migration needs a written plan in its pull request description before it is run; order 046
recorded the WP21 numbers and the state of `0017`-`0021`.

Historical exception: `0009` has two files (`0009_add_display_status.sql` and
`0009_api_read_indexes.sql`). They are already in the chain, apply in filename order, and the
number is never reused; this is recorded here so the duplicate is a known exception, not a
precedent for a new number.

## Reserved numbers

Rows `0001`–`0012` are the baseline chain that predates the reservation
register; they are listed so the register covers every file in
`packages/db/migrations/`, which `scripts/ci/schema-inventory.test.mjs`
now checks. Their "what it adds" is read from the filenames, not from a
work-package record.

| Number | Work package        | What it adds                                                                                                                                  | State                                                                                                                                                                                             |
| ------ | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0001   | baseline            | baseline v1.3.1 schema                                                                                                                        | in use (`0001_baseline_v1.3.1.sql`)                                                                                                                                                               |
| 0002   | baseline            | auth sessions and roles                                                                                                                       | in use (`0002_auth_sessions_and_roles.sql`)                                                                                                                                                       |
| 0003   | baseline            | spec block uniqueness                                                                                                                         | in use (`0003_spec_block_uniqueness.sql`)                                                                                                                                                         |
| 0004   | baseline            | S04 enforcement                                                                                                                               | in use (`0004_s04_enforcement.sql`)                                                                                                                                                               |
| 0005   | baseline            | S04 fitment consistency                                                                                                                       | in use (`0005_s04_fitment_consistency.sql`)                                                                                                                                                       |
| 0006   | baseline            | vehicle price and acceleration                                                                                                                | in use (`0006_vehicle_price_and_acceleration.sql`)                                                                                                                                                |
| 0007   | baseline            | model year nullable                                                                                                                           | in use (`0007_model_year_nullable.sql`)                                                                                                                                                           |
| 0008   | baseline            | car row uniqueness                                                                                                                            | in use (`0008_car_row_uniqueness.sql`)                                                                                                                                                            |
| 0009   | baseline            | display status; API read indexes (documented duplicate, see above)                                                                            | in use (`0009_add_display_status.sql`, `0009_api_read_indexes.sql`)                                                                                                                               |
| 0010   | baseline            | schema hardening                                                                                                                              | in use (`0010_schema_hardening.sql`)                                                                                                                                                              |
| 0011   | baseline            | search functions                                                                                                                              | in use (`0011_search_functions.sql`)                                                                                                                                                              |
| 0012   | baseline            | confidence guard                                                                                                                              | in use (`0012_confidence_guard.sql`)                                                                                                                                                              |
| 0013   | WP14                | currencies                                                                                                                                    | in use                                                                                                                                                                                            |
| 0014   | WP15                | contact_users                                                                                                                                 | in use                                                                                                                                                                                            |
| 0015   | WP17                | outreach                                                                                                                                      | in use                                                                                                                                                                                            |
| 0016   | WP22                | translations                                                                                                                                  | in use                                                                                                                                                                                            |
| 0017   | —                   | —                                                                                                                                             | reserved (D12/D18, owner approval)                                                                                                                                                                |
| 0018   | —                   | CC-BY-SA enforcement                                                                                                                          | in use (`0018_cc_by_sa_rejected.sql`)                                                                                                                                                             |
| 0019   | —                   | image cleanup                                                                                                                                 | in use (`0019_image_cleanup.sql`)                                                                                                                                                                 |
| 0020   | —                   | —                                                                                                                                             | reserved (D12/D18, owner approval)                                                                                                                                                                |
| 0021   | —                   | —                                                                                                                                             | reserved (D12/D18, owner approval)                                                                                                                                                                |
| 0022   | WP21                | parts and service centres                                                                                                                     | in use (`0022_parts_and_service_centers.sql`, approved order 042)                                                                                                                                 |
| 0023   | WP21                | verification for the WP21 tables                                                                                                              | in use (`0023_extend_approve_verified.sql`, approved order 046)                                                                                                                                   |
| 0024   | 046 §6              | manufacturers provenance                                                                                                                      | in use (`0024_manufacturers_provenance.sql`)                                                                                                                                                      |
| 0025   | WP28                | push_tokens, notification_preferences                                                                                                         | in use (`0025_push_notifications.sql`)                                                                                                                                                            |
| 0026   | 048                 | manufacturers source required                                                                                                                 | in use (`0026_manufacturers_source_required.sql`, approved order 048)                                                                                                                             |
| 0027   | 056 §WP42           | legacy seed rows back to unverified                                                                                                           | in use (`0027_seed_backfill.sql`)                                                                                                                                                                 |
| 0028   | WP44                | parts expansion, fitment provenance and dedupe                                                                                                | in use (`0028_parts_expansion.sql`)                                                                                                                                                               |
| 0029   | WP59                | AI images marked not displayed                                                                                                                | reserved, held by #246                                                                                                                                                                            |
| 0030   | WP61                | parts for the Egypt catalogue                                                                                                                 | reserved, held by #243                                                                                                                                                                            |
| 0031   | WP46                | vehicle model provenance                                                                                                                      | reserved, held by #235                                                                                                                                                                            |
| 0032   | WP58                | vehicle model provenance (300 models)                                                                                                         | dropped on rebase                                                                                                                                                                                 |
| 0033   | WP66                | garage                                                                                                                                        | reserved                                                                                                                                                                                          |
| 0034   | WP67                | favourites                                                                                                                                    | reserved                                                                                                                                                                                          |
| 0035   | WP68                | notifications                                                                                                                                 | reserved                                                                                                                                                                                          |
| 0036   | WP69                | preferences                                                                                                                                   | reserved                                                                                                                                                                                          |
| 0037   | WP82                | variants                                                                                                                                      | reserved                                                                                                                                                                                          |
| 0038   | —                   | released (WP50 moved to 0041)                                                                                                                 | reserved, unused (order 068)                                                                                                                                                                      |
| 0039   | —                   | held by #250                                                                                                                                  | reserved, held by #250                                                                                                                                                                            |
| 0040   | WP45b               | service_centers.city_ar                                                                                                                       | in use (`0040_service_centers_city_ar.sql`)                                                                                                                                                       |
| 0041   | WP50                | seats, doors, top speed on the config                                                                                                         | in use (`0041_vehicle_figures.sql`)                                                                                                                                                               |
| 0042   | 068 §4 / #242       | asset_licenses.license_scope: the 2D/3D licence split                                                                                         | in use (`0042_licence_scope.sql`, order 068)                                                                                                                                                      |
| 0043   | —                   | verified-row edit demotes the row                                                                                                             | held elsewhere (`0043_verified_row_edit_demotes.sql`, commit d9ab8a43, not on main)                                                                                                               |
| 0044   | 079                 | one unnamed trim per production year                                                                                                          | in use (`0044_trim_null_uniqueness.sql`, import fix §5)                                                                                                                                           |
| 0045   | 079                 | a configuration knows its source record                                                                                                       | in use (`0045_vehicle_config_source_identity.sql`, import fix §7)                                                                                                                                 |
| 0046   | 079                 | a model slug is unique inside its brand                                                                                                       | in use (`0046_model_slug_per_brand.sql`, import fix §6)                                                                                                                                           |
| 0047   | 079                 | a configuration may state no engine, transmission or drivetrain                                                                               | in use (`0047_nullable_powertrain_refs.sql`, import fix §7)                                                                                                                                       |
| 0048   | 079                 | `search_catalog` keeps a configuration with no powertrain                                                                                     | in use (`0048_search_catalog_nullable_powertrain.sql`, import fix §7)                                                                                                                             |
| 0049   | —                   | held by separate work                                                                                                                         | reserved, not on `main`                                                                                                                                                                           |
| 0050   | A–E                 | the reviewer's specification fields on the configuration                                                                                      | in use (`0050_vehicle_specification_fields.sql`)                                                                                                                                                  |
| 0051   | engine code         | an engine's factory code may be unknown; identity is internal                                                                                 | in use (`0051_engine_identity_nullable_code.sql`, owner order 22 Dec 2026)                                                                                                                        |
| 0052   | —                   | a generation records where its production years came from                                                                                     | in use (`0052_generation_provenance.sql`, reviewer order 22 Dec 2026)                                                                                                                             |
| 0053   | generation source   | generation `retrieved_at`; production year may stand without a generation                                                                     | in use (`0053_generation_source_or_missing.sql`)                                                                                                                                                  |
| 0054   | search              | `search_catalog` finds a car with no generation                                                                                               | in use (`0054_search_without_generation.sql`)                                                                                                                                                     |
| 0055   | #119                | the search folds a dash on both operands                                                                                                      | in use on this branch (`0055_search_dash_normalize.sql`); approved by owner, 2026-12-26, explicit rule 2 exception; production application pending                                                |
| 0056   | search fix          | `search_catalog` keeps a configuration with no powertrain                                                                                     | in use on this branch (`0056_search_keeps_null_powertrain.sql`); production application not proven from the repo                                                                                  |
| 0057   | named trims         | a named trim category holds many configurations                                                                                               | approved by owner, 2026-12-27, explicit rule 2 exception; in use on this branch (`0057_trim_categories.sql`); production application not proven from the repo                                     |
| 0058   | parts/dealers       | final parts-and-dealers marketplace system                                                                                                    | in use (`0058_parts_dealers_marketplace.sql`)                                                                                                                                                     |
| 0059   | service centres     | hours, services, badges and reviewer link                                                                                                     | in use (`0059_service_center_hours_services_badges.sql`)                                                                                                                                          |
| 0060   | community           | community photo/saves/reports and newsletter subscriptions                                                                                    | in use (`0060_community_newsletter.sql`)                                                                                                                                                          |
| 0061   | fitment claims      | mark transferred NGK/ATE claims reference-only                                                                                                | in use (`0061_mark_transferred_fitment_claims.sql`); production row state not proven from the repo                                                                                                |
| 0062   | moderation          | spam holds, user penalties and part-offer reports                                                                                             | in use (`0062_moderation_penalties_offer_reports.sql`)                                                                                                                                            |
| 0063   | active catalogue    | search serves active trims/configurations; whole source-provenance pairs                                                                      | in use on this branch (`0063_active_catalogue_search.sql`); not applied to any shared/production database by this change                                                                          |
| 0064   | car-spec nine       | per-field provenance, qualified width/consumption/battery, hydrogen, canonical values, model aliases/identity, payload/towing/pickup/off-road | in use on this branch (`0064_car_spec_nine_schema.sql`); production applied level not proven from the repo; no model batch                                                                        |
| 0065   | 0050 gaps           | fuel/octane gate, octane raw scale/conversion, equipment qualifiers, spec contradiction checks                                                | in use on this branch (`0065_vehicle_specification_qualifiers.sql`); production applied level not proven from the repo; no model batch                                                            |
| 0066   | report resolution   | optional moderator comment; resolution reason is the decision type (community + offer reports)                                                | in use on this branch (`0066_report_resolution_comment.sql`); production applied level not proven from the repo                                                                                   |
| 0067   | dimensions check    | official-check kind/scope on field_provenance; dimensions resolution view (documented not_published resolves)                                 | in use on this branch (`0067_dimensions_resolution_official_check.sql`); production applied level not proven from the repo; no model batch, no value invented                                     |
| 0068   | community reports   | one open report per reporter/post (partial unique index)                                                                                      | in use on this branch (`0068_community_report_open_unique.sql`); production applied level not proven from the repo; existing duplicate open rows must be moderator-resolved before apply          |
| 0069   | search gate         | search_catalog excludes rejected/deprecated configurations and published products                                                             | in use on this branch (`0069_search_rejected_gate.sql`); production applied level not proven from the repo; unverified rows stay searchable                                                       |
| 0070   | search active gate  | search_catalog excludes inactive brands/manufacturers                                                                                         | in use on this branch (`0070_search_active_brand_gate.sql`); production applied level not proven from the repo; deactivating a manufacturer removes its cars from search, list, detail and facets |
| 0071   | fitment attribution | part_fitments creator/source-note user attribution for separation of duties                                                                   | in use on this branch (`0071_fitment_creator_attribution.sql`); production applied level not proven from the repo; legacy unattributed claims are not raisable until re-declared                  |
| 0072   | dimensions category | car_spec_dimensions_resolution single category per field, conflict first                                                                      | in use on this branch (`0072_dimensions_single_category.sql`); production applied level not proven from the repo; category counts sum to eight                                                    |
| 0073   | approve gate        | fn_approve_verified pending-only (unverified/in_review) with a non-empty reason                                                               | in use on this branch (`0073_approve_verified_pending_only.sql`); production applied level not proven from the repo; rejected/deprecated rows can no longer be resurrected to verified            |

In one line, as the orders state it:

```
0016 = WP22 translations (in use) · 0017-0021 reserved (D12/D18, owner approval) · 0022 = WP21 (approved) · 0023 = WP21 verification (approved, order 046) · 0024 = manufacturers provenance (in use) · 0025 = WP28 push notifications (in use) · 0026 = manufacturers source required (order 048) · 0027 = M1-debt backfill (in use) · 0028 = WP44 parts expansion (in use) · 0029 = WP59 images (#246) · 0030 = WP61 parts (#243) · 0031 = WP46 provenance (#235) · 0032 = WP58 provenance (dropped on rebase) · 0033 = WP66 garage · 0034 = WP67 favourites · 0035 = WP68 notifications · 0036 = WP69 preferences · 0037 = WP82 variants · 0038 = released, unused (order 068) · 0039 = #250 · 0040 = #252 · 0041 = WP50 vehicle figures (in use) · 0042 = #242, 068 §4 licence scope (in use)
```

`0018` and `0019` are in the list because the files exist on `feat/vision-phase-a`: the CC-BY-SA
enforcement and the image cleanup landed there, and a number that has a file is never reused. `0017`,
`0020` and `0021` have no file and no approved work package, so they stay reserved. `0024` is
manufacturers provenance, claimed by order 046 §6 before it was written and now on
`feat/vision-phase-a`. `0025` is WP28's push notifications, claimed in the
order that asked for the work (042/044) and written as `0025_push_notifications.sql`; `0020` is also
held by `feat/password-reset`, which will renumber to a reserved-and-approved number when it merges.

`0027` is the next free number after `0026`: order 056 (WP42) took it for the M1-debt backfill
rather than reusing a number another open branch holds. A branch that later wants a number above
`0027` reserves it here first, in the same change that creates the file.

`0041` is WP50's. Order 066 reserved `0038` for it after the fix first took `0030`: order 062's fix
needed a migration for seats, doors and top speed on `vehicle_configurations`, and `0030` was already
WP61's on an open branch (#243). Order 068 then moved it again, because the register has to read in
ascending order: #250 carries `0031` and `0039`, #252 carries `0040`, so `0041` is the next number
free above them and `0038` stays reserved and unused. The file is `0041_vehicle_figures.sql`; no
`0030_vehicle_figures.sql` or `0038_vehicle_figures.sql` was ever pushed past one run.
`0029`–`0037` are held as the table says: #246, #243, #235 and the order 066 work packages.

`0028` is WP44's: order 056 assigned it to the parts and fitment provenance work, rule 16 keeps it
off every branch but WP44's, and it is the number `0028_parts_expansion.sql` carries.

`0043` and `0044`: `0043_verified_row_edit_demotes.sql` exists in history (commit `d9ab8a43`) and is
not on `main`; rule 5 keeps the number with the work that created it, so it is not free. `0044` is
therefore the next number, taken by the import fix for §5 (one unnamed trim per production year).
It is one migration with a tested rollback and no data rewrite. `0045` (a configuration knows its
source record) and `0046` (a model slug is unique inside its brand) follow it on the integration
branch, in that order, each with its own number.

`0040` is WP45b's: the Arabic city on `service_centers`, in its own column because the one
`city` column holds the page's own wording and an Arabic name there would either break that rule
or be a translation of what the page printed. It is filled only from a page that publishes the
city in Arabic; a row whose page is English leaves it NULL. The numbers between `0025` and `0040`
belong to the packages the order 066 register lists on the WP43, WP50 and WP58 branches.

`0047`, `0048` and `0050` reached `main` without a row here; they are listed above so the register
reads in ascending order and a new branch can see which numbers are taken. `0049` is named in
`0050`'s own header as belonging to separate work and is still not on `main`.

`0051` is this change's: the engine code stops being mandatory and an engine row gains the
importer's own identity, because the 45 cars whose engine data is being added state no factory code
in any source reviewed for them and under `NOT NULL` not one of them could be stored.

`0052` is this change's: a generation carries `source_url` and `source_id` on the row, the way
`service_centers` and `compatibility_records` carry theirs, because the page its production years
were read from lived only in `audit_logs`. It adds no flag and backfills nothing: `end_year` NULL
still means either "still in production" or "end unknown", and the two states stay as they are
until a source can tell them apart.

`0055` is #119's: the owner's order of 26 December 2026 (part 3) applies one comparison rule to the
query and to the stored text, and the stored side is folded by `search_normalize()`, so the rule
goes into that function and its five trigram indexes are rebuilt. `0053` and `0054` reached the
branch without a row here and are not renumbered by this change; `0055` is the next free number
above them. It is reserved here in the same change that creates the file, as rule 1 asks. It is **approved by the owner on 26 December 2026** as an explicit exception to rule 2 for a number outside the approved range; no database has applied it yet, and production application is pending.

`0056` is this change's: 0047 made `transmission_id` and `drivetrain_id` nullable, 0048 made
`search_catalog` read both with a LEFT JOIN for exactly that reason, and 0054 rewrote the function
for `generations` and put the two powertrain joins back to inner joins while its own header said it
changed only the generation join. 0055 copied that body. The correction is a new migration rather
than an edit to `0054` or `0055`, because an applied migration is not edited (MATRIX-CHECK-0054).
It changes no column, writes no row and leaves the signature alone, so `db-types.ts` does not move.
Rule 2 applies to it: `0056` is outside the approved range. The number is authorised through the
project's review authority under the 2026-12-27 delegation, not by a fresh owner exception. No
database has applied it, and production application is pending.

## The rules that go with the register

1. **A number belongs to one work package.** `0013` is WP14's and to nothing else. Any other branch
   that has created a `0013_*.sql` renumbers before it is reviewed, and updates its own plan and its
   own references in the same change.
2. **A number outside the approved range needs the owner's explicit approval.** Orders 012 to 016
   allowed `0013`-`0016`. `0022` and `0023` were approved for WP21 by orders 042 and 046.
3. **Every migration carries a plan in its pull request description before it runs**: What, Why,
   Dependencies, Rollback, Estimated rows, Tested on. Order 016 fixed that shape, following the way
   `0010` was done.
4. **Every migration has a tested rollback.** `pnpm db:rollback:test` migrates up, down and up again
   and refuses unless the schema fingerprint matches.
5. **A number is never reused.** A withdrawn migration leaves its number behind rather than freeing
   it, so a reference to "0014" means the same thing in every report ever written.

## Where a new reservation is recorded

Add the row to the table above and one line to
[`docs/architecture/decisions.md`](architecture/decisions.md), in the same change that creates the
migration. The register is the index; the decision log carries the reason.

`0063` is this change's: 0057 made trim/configuration identity partial on
`lifecycle = 'active'` but changed no reader, so retired rows still appeared
in `search_catalog`. 0063 preserves 0056's search body and adds the active
condition to vehicle hits plus an active-configuration existence condition to
brand/model hits; the API list/detail/facets and importer identity lookups
apply the same rule in code. It also refuses half-written source provenance
(a source-record pair with one side missing/blank, a `retrieved_at` with no
source, a blank `source_url`, and a self-pointing or authorless catalog
alias). It writes no row; a database already holding a half state fails
closed for an explicit data decision. Rollback restores 0056's search body
and drops only 0063's checks.

`0064` is the nine-schema car-spec package. Inventory first (decision 8):
0041, 0045, 0050, 0052 and 0057 are present on this branch and 0063 was
in-flight parallel work when 0064 was written, so 0064 builds on 0063's
search body; the production database's applied level is **not proven from
the repository** and is not claimed. Plain ADD/CREATE statements fail
closed on divergence. It adds per-field provenance with one active record
per entity/field and supersedes history; qualified body/mirrors width
(legacy `width_mm` deprecated and excluded from qualified display);
consumption and electric/hydrogen range qualified by measurement cycle
and market with no cycle conversion (`not_stated` stored but unqualified);
separate battery gross/usable (legacy capacity deprecated) with structured
AC/DC charge power and SOC windows; hydrogen/fuel-cell fields; canonical
controlled values for fuel, electrification, body, segment, transmission/
drivetrain codes, airbag positions and power/torque bases, mapped only by
the written map in `packages/db/scripts/lib/car-spec-schema.mjs`, with
unmapped legacy values preserved raw in `car_spec_value_quarantine` and
their canonical column nulled so completeness stays blocked; approved
Arabic model names in `translations` gated by `model_name_ar` provenance
with origin, plus separate `model_aliases` (collision stops approval;
alias/Arabic search reaches the same model) and
`model_identity_relations` (`catalog_aliases` remains only for retired
catalogue rows); and payload, towing, pickup-bed dimensions and off-road
angles. Resolution completeness (every field verified, not published after
inspection, not applicable with reason, or declared derived for duplicate
units only) is reported separately from value coverage by
`car_spec_resolution_summary`; `not_recorded` and open conflicts block
completeness, and price stays outside publication/completeness. Rollback
refuses while provenance, aliases, relations, quarantine/mapped values or
any new-schema data exist, and restores 0063's search body. No model batch
was imported and no value was invented by this migration.

`0065` closes the gaps `0050` named in its own header and column comments
that `0064` left open, without editing either published migration: the
fuel/octane rule becomes a deferred cross-table gate (octane only beside
petrol, hybrid, plug-in hybrid, or a range extender's petrol generator;
never diesel, plain electric, hydrogen or unstated fuel, with a fail-closed
pre-check on rows already violating it); the octane raw figure, its RON/AKI
scale and whether it was converted become structured qualifier columns
coherent with the rating (0050's F1), with legacy unqualified ratings and
AKI conversions outside the defined 87/91/93 table flagged in
`car_spec_unqualified_configurations` rather than backfilled; the equipment
qualifiers 0050 said were not recorded (parking-sensor end, CarPlay/Android
Auto wired-versus-wireless, powered-seat scope, audio-system brand) become
closed-set columns that may only sit beside a true boolean; and the A-E
columns refuse blank free text, airbag positions beside a zero count or
with duplicated codes, and usable battery capacity above gross. It invents
no vocabulary for the free-text fields 0050 deliberately left open, writes
and backfills no value, and imports no model batch. Rollback refuses while
any qualifier column carries a value and restores 0064's view and 0050's
comments verbatim.

`0066` records the reviewer DTO decision on report resolution: the moderator
comment is optional, not mandatory. `resolution_reason` on both
`community_reports` and `part_offer_reports` records the decision type
(`resolved`/`dismissed`) and nothing else; a comment written at closure is
stored in `resolution_comment` and shown in admin. Existing closed offer
reports move their old mandatory comment into `resolution_comment` so no
moderator text is lost; existing closed community reports get the decision
type as reason with resolver/time left NULL (unknown, not invented).
Rollback moves the comment back into the offer `resolution_reason` and drops
the added columns.

`0067` records the owner dimensions criterion for the 2000, relayed by the
reviewer: a documented `not_published_by_source` resolution after a specific
official check completes spec filling for that field, no new batches are
created for full-dimensions strictness, and the candidate pool is ordered
officially-complete first and impossible last with a documented resolution.
0064 required the checked source, URL, date and evidence; 0067 adds the
check kind and scope, refuses a value on an unpublished resolution, and
adds `car_spec_dimensions_resolution`, which counts only a fully documented
unpublished record as resolved and keeps `officially_complete` (every
dimension field value-verified) separate. The requirement is `NOT VALID`
so pre-0067 rows are not silently repaired or invented; the view counts
them unresolved until their check is recorded. Rollback refuses while any
record carries official-check evidence. No model batch and no spec filling
here: filling stays with the reviewer.

`0068` adds a partial unique index so one reporter can hold only one open
community report per post, matching the service refusal and holding under
concurrency. It deletes nothing: if a shared database already has duplicate
open rows, a moderator resolves them before apply rather than the migration
inventing a decision. Rollback drops only the index.

`0069` closes the search side of the publish gate: `search_catalog` gains
the same rejected/deprecated exclusion catalogue list/detail already had,
in brand/model existence, vehicle hits and part hits, including the bare
vehicle/part concept answers. Unverified rows stay searchable and labelled.
It rewrites no row; rollback restores 0064's function body verbatim.

`0070` makes the admin manufacturer switch real in search: `search_catalog`
gains `brands.is_active`/`manufacturers.is_active` predicates in every
vehicle branch (0069's body otherwise), matching the API list/detail/facets
gate. It rewrites no row; rollback restores 0069's function body verbatim.
Before applying to production, the applied level and any inactive
brand/manufacturer rows carrying live cars must be reported, because those
cars leave the public catalogue by design once this lands.

`0071` attributes every part fitment claim and its source note to the user
who declared them, so a reviewer who also deals cannot raise their own
claim through another dealer's offer on the shared definition. Legacy rows
stay unattributed and unraisable until another dealer re-declares them.
Rollback drops only the two attribution columns.

`0072` gives each dimension field one category in
`car_spec_dimensions_resolution` (conflict first), so category counts sum
to eight and `officially_complete` cannot stand beside an open conflict.
It rewrites no row; rollback restores the 0067 view body verbatim.

`0073` closes the database approval door: `fn_approve_verified` approves
only pending rows (`unverified`/`in_review`) and requires a non-empty
reason, matching the API rule, so a rejected or deprecated row cannot be
resurrected to `verified` by another caller. It rewrites no row; rollback
restores the 0023 function body verbatim.
