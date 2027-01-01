# VISION final-launch gates — one launch, no partial launch

Decision recorded 2027-01-01: there is no first/expanded partial launch. The
site launches once, complete, only after every gate below closes and the
reviewer explicitly approves merge/publish after notification. Merging to
`main` auto-deploys production web and API, so merge is publish.

## Counts that are documented today

| Area                          |                                                                                                                              Documented count | Gap to final                                                                                                                        |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------: | ----------------------------------------------------------------------------------------------------------------------------------- |
| Live catalogue                |                                                                                          595 distinct models, 61 brands, 3,063 configurations | 1,405 models to 2,000; final configuration count is not known until every category is enumerated from sources                       |
| 2,000-model index             |                                                        1,990 confirmed + 10 pending identities; 314,000 resolved fields reported for index v2 | 10 identities held until the authentic live-595 export; field denominator is unknown until categories/configurations are enumerated |
| Repository spec dataset       |                                                                         35 models, 82 variants, 1,318/2,788 values (47.3%), all 1,318 sourced | Historical subset only; it does not prove live-595 or 2,000-model completeness                                                      |
| Designs                       |                                                      52/52 approved; latest 16 audited 11 implemented, 3 partial (09/10/15), 2 absent (02/13) | 5 design surfaces to complete, then exact-head laptop/mobile proof                                                                  |
| Parts data                    |                                     979 draft parts (539 spark plugs, 348 brake shoes, 92 drums); 9,521 transferred fitment claims unverified | No draft/unverified claim publishes as confirmed; approved dealer offers and reviewed fitments only                                 |
| Workshops                     |                                                                                                                           158 locator records | Verify every record, hours/services and detail page before launch                                                                   |
| Catalogue image files in repo |                                         1,496 originals in `public/cars`, 3,246 files including 840/1680 derivatives, 186,829,905 bytes total | File count is not model/configuration coverage; mapping to 2,000 models is unproven                                                 |
| Owner batch 1                 |                                                          199 pictures, 196 unique owner names, about 138 model-ish names after stripping year | 0 of 199 were linkable to importer rows in the linkability audit; exact model/year/trim mapping still required                      |
| Owner batch 2                 | 1,242 pictures, rows 1001–2242, 314 model names; 300 models with 4 views, 14 with 3 views; views: front 300, rear 314, side 314, interior 314 | No year/trim in the record titles; 14 missing front views within that batch; identity mapping still required                        |
| Named catalogue renders       |                                                                                                                              54 `car-*` files | Withheld record; never substitute for a wrong car                                                                                   |
| Image display registry        |                                                                                                     16 records: 4 displayed, 12 not displayed | Per-file displayed record plus published `vehicle_images` row required before serving                                               |
| GLB files                     |                                                                                          15 public GLB files, 6,083,168 bytes, all registered | Only Mazda 3 Hatchback is conditionally approved for studio; coupe/SUV/test models are spike-only and out of production studio      |
| 3D sourcing pool              |                                    500 cars screened in the old pool: 467 with a free candidate, 33 without; 119 screened, 52 pass, 67 reject | Candidate is not approval; every published GLB needs its own complete licence/source record and reviewer approval                   |

Numbers not documented are not invented: final brands, categories,
configurations, dealers, offers, community posts and GLB models have no
honest final count until their source inventory closes.

## Gate order

### 1. Identity and live export

- Production owner runs the read-only authentic export for the live
  595/61/3,063 database with source label, environment, commit and expected
  counts. Public scraping does not settle identity.
- Resolve the 10 pending identities only from aliases/slugs/years/
  configurations in that export. No merge/delete/redirect/import before it.
- Approved deletions retire and redirect to the survivor; never hard-delete.

### 2. 2,000 models, categories and differences

For every one of the 2,000 distinct models:

- Enumerate every documented generation, model year, market, body variant,
  trim/category, engine, transmission and drivetrain configuration.
  Body variants are configurations unless the manufacturer documents a truly
  separate model name.
- A category may hold many configurations; configuration identity is
  trim + engine + transmission + drivetrain + stated body. No invented
  composite trim names and no dropped documented powertrain.
- Every classified spec field on every configuration ends in exactly one
  state: `value_verified`, `derived_value` with documented rule/source,
  `not_published_by_source` after a specific official-source check, or
  `not_applicable` with a reason. `not_recorded` and `conflict_open` block
  launch.
- Every value carries field-level provenance: source, URL as read, retrieval
  date, evidence, raw value/unit, measurement definition where required, and
  market/generation/year/trim context. A row-level source never proves a
  field.
- Differences between categories are shown from the configurations
  themselves; no summary replaces the full classified spec page.
- Import as drafts first, preserve source copies/fingerprints, run the
  nine-package schema/provenance order and the 9-item acceptance gate, and
  obtain explicit approval before actual import.

### 3. Images: inventory before asking for more

Target: **8 pictures per model = 16,000 pictures for 2,000 models**, unless
the reviewer changes the unit from model to configuration. If the unit is
configuration, the target is `8 × final configuration count`, which cannot
be numbered until Gate 2 closes.

Required angles, one each:

1. front three-quarter
2. rear three-quarter
3. side profile
4. front
5. rear
6. front interior / dashboard
7. rear interior / seats
8. cargo area or model-defining detail, labelled as what it is

Inventory schema for every file, before any new request to the owner:

`file_id, sha256, bytes, width, height, source_batch, owner_row, drive_file_id,
brand, model_id, generation, model_year, trim/category, configuration_id,
angle, colour, market, identity_evidence, identity_status
(exact|model_only|unmatched|wrong), licence_record_id, display_status,
vehicle_image_row_id, duplicate_of, dead_link_checked_at, reviewer, reviewed_at`

Rules:

- Inventory the repository first, then the owner's Drive after the a15
  account is linked. The reported 4,000–5,000+ Drive pictures are not counted
  as coverage until each file is hashed and mapped.
- Exact model/year/trim mapping is required for a configuration claim.
  Model-only pictures may illustrate the model only when labelled model-only;
  they never prove a trim/year.
- A wrong-car picture is withheld, never renamed into place. Missing angle
  stays missing in the report until a correct file arrives.
- Dead-link check covers registry references, derivatives and Drive links;
  repository audit on 2027-01-01 found 0 missing registry references, 0
  missing batch originals/derivatives and 0 hash mismatches for the 1,242
  batch-2 originals and 199 owner files.
- Only then produce the exact missing list by model and angle for the owner.
  Do not ask for a blanket number before the inventory.

### 4. Complete product surfaces, together

All of these must be complete in the same launch; none is a later phase:

- Catalogue, car detail, comparison, search and filters over the final data.
- Studio: approved GLB assets only, per-asset licence/source record, visible
  attribution, no catalogue-spec claim from a model, exact-head performance
  proof. Incomplete/spike GLBs stay out.
- Parts and dealers: approved dealers only, reviewed fitment trust, market
  synonyms, fingerprint deduplication, 30-day offer life, «اتباعت» sold state,
  external photos verified before approval. The 9,521 unverified claims never
  display as confirmed and never pass by bulk approval.
- Workshops/dealers directories with verified records only; no invented
  dealer count.
- Community: text, comments, likes/saves, reports, spam pre-moderation,
  penalties and moderation queue. External-image posts held for review.
- Account and garage: authenticated ownership enforced by the API; profile
  visibility honoured; garage rows scoped to the caller. The expanded-launch
  code change admits account/garage/community-viewer only on an explicit
  variable plus a recognised production declaration; undeclared production
  stays closed. This is not a partial launch: the variables are set only as
  part of the final launch.
- Admin/moderation: parts queue, community reports, penalties, users, media
  licence read/revoke and audit. Unbounded list risks must be closed or
  explicitly accepted by the reviewer with evidence.
- Designs 09/10/15 completed and 02/13 built, including their backend/email/
  favorites decisions. No dead or decorative important button.
- Public registration and finance remain closed unless a separate reviewer
  decision opens them with a verified source; no invented prices, rates or
  instalments.

### 5. Storage

- Community, part and admin-media uploads stay hard-closed in production
  until free durable storage is proven with moderation, deletion and backup.
- Final launch does not open uploads on temporary local disk. If durable
  storage cannot be proven free, uploads stay closed and the reviewer must
  explicitly accept that as the complete-launch posture; otherwise launch
  waits.
- Existing-photo read/delete for supervision stays available.

### 6. CI, Preview, migrations and backup

- Fix CI causes in one batch without weakening checks: Prettier, importer
  frozen counters in fixtures, API failures, Audi gated-image optimizer rule,
  and `GAP_PHASE=private` for localhost CI web jobs.
- Green CI must be read on the exact head. Local passes are not CI green.
- Exact-head Preview visual/moderation pass at laptop 1440 and mobile 390,
  including home, catalogue, car, compare, studio, parts, workshops,
  community, account, garage and admin. A Preview that errors is not ready.
- Production facts before migrations: applied migration level, 0061 counts
  over the 9,521 claims, client-IP/proxy chain, publishing source and
  auto-publish behaviour.
- Documented production or equivalent backup **and restore** proof before
  production migrations; CI alone is not backup proof.
- Migrations 0055–0073, or the verified remaining subset, one per dispatch
  with verification after production facts. No migration before backup proof.
- One push carries the whole batch after CI/Preview coordination; no separate
  pushes that cancel checks.

### 7. Final approval

- Reviewer receives the complete evidence pack: counts, gaps closed, CI head,
  Preview proof, migration/backup proof, image inventory and missing list,
  GLB registry, moderation pass and rollback plan.
- No merge, publish, import or production variable change before the
  reviewer's explicit final approval after notification.
- No money, no paid service, no secret in chat or repository.
