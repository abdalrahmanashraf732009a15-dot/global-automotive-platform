# CHANGELOG

> **خلاصة عربية:** سجل تغييرات حزمة المرحلة 01 من v1.0 حتى v1.3.1: كل تصحيح بإصداره وتاريخه وسببه، والسطور القديمة تحتفظ بحالة تاريخها.

## Cleanup at the start of Stage 02 (2026-12-03)

- README and completion report: status now "Stage 01 approved by the owner" (was "NOT approved / Stage 02 not started").
- Completion report G0 item 2: the old line "Arabic support of competitors not checked" now reads "Arabic support of 10 of the 12 competitors not checked (UNVERIFIED; only RockAuto and Bring a Trailer were checked)".
- No other content changed. History entries below keep the status that was true on their date.

## v1.3.1 post-approval corrections (2026-12-03, after the owner approved Stage 01)

- Completion report, "Unverified or limited" line and section K: wording now "Arabic support of 10 of the 12 competitors (only RockAuto and Bring a Trailer were checked)" (was "10 competitors").
- Constraint tests re-run on the v1.3.1 SQL: native PostgreSQL 16.2 (pgserver 0.1.4, Linux), schema loaded with 0 ERROR lines, 51 tests, 51 passed, 0 failed. Real output with per-test lines is in 04_DATABASE_DESIGN/CONSTRAINT_TEST_RESULTS.txt. The PGlite run was not repeated. Not run on Windows. Report sections B and J and the Windows guide text updated.
- README folder map now matches the zip (no _archive folders inside the zip; older versions live only in the Google Drive copy).
- No other content changed. File names keep v1.3.1.

## v1.3.1 (final fix round, 2026-12-03)

File names carry the version (_v1.3.1). Older versions are archived (Drive folders `_archive_v1.0` to `_archive_v1.3`), nothing deleted. Status: NOT approved. Stage 02 not started. All web checks dated 2026-12-03.

### Fix 1: Competitors

- Problem: Master section 25 said 10 competitors but listed 8 (the v1.3 report repeated "10 sourced rows").
- Fixed: 12 sites in Master 25 (3DTuning, Porsche, BMW USA, eBay Motors, RockAuto, Summit Racing, Sketchfab, TurboSquid, Cars.com, Edmunds, Reddit r/cars, Bring a Trailer), each with URL, date, what they do, 3D quality, Arabic/RTL, monetization, one weakness (our judgement). RockAuto re-opened. Summit Racing: bot check, UNVERIFIED.
- Verify: Master 25.

### Fix 2: Generation data and sources

- McLaren 600LT: now a row of the 570S family (Wikipedia + McLaren page). Its end year is UNVERIFIED.
- Plan 100 has new columns J to N: generation status, source type (manufacturer / Wikipedia / other), source URL, last checked, re-check due. Counts: 5 primary, 24 secondary, 71 unsourced. Secondary rows cannot be Hero (checked by the build script).
- Corrected claim: v1.3 "24 fixed" meant secondary sources only.
- Verify: workbook INITIAL_VEHICLE_DATA_STRUCTURE, sheet Plan 100; Technical Decisions 8.6, 8.7; Master 24.

### Fix 3: Storage math

- Technical Decisions 7.1a: full table. Total 6,525 MB, about 6.5 GB (replaces 4.5 GB and 5.2 GB). Medium = 50% and Low = 25% of the High file, applied to full models and parts. Photos only for 75 cars. R2 free tier 10 GB-month (Cloudflare pricing page, read 2026-12-03).
- Verify: Technical Decisions 7.1a; Master 24.

### Fix 4: Reddit

- Tracker figure removed. Official source: moderators' post of 2020-09-03. Current count UNVERIFIED. Master 25.

### Fix 5: GitHub

- Repo https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform, issues #1 to #8 checked live; links in Technical Decisions 4.12. The earlier "not found" was before the repo existed. Issue bodies still say v1.2 (cannot be edited with the available tools); each got a v1.3.1 comment.

### Fix 6: Legal

- Technical Decisions 9.2: column "What we do instead". New 9.4 Safe content sources with license links. Master 26 rewritten. Not legal advice; a lawyer must review before launch.

### Fix 7: Realism and performance

- Numbers stay PROPOSED. Technical Decisions 8.8 (tools) and 8.9 (measurement sheet); CSV template in 06_TECHNICAL_DECISIONS.

### Fix 8: Diagrams

- Architecture (file SYSTEM_ARCHITECTURE): arrows no longer cross the "4 BACKEND" and "5 DATA STORES" headings; "6 BACKGROUND WORKERS" heading shortened so the "outbox events" label no longer covers it. Sitemap and moodboard re-viewed, no clipping found. PNGs exported at 2x. The full ERD overview keeps many long crossing connectors (overview only; per-domain pages are readable).

### Fix 9: Consistency (file, section)

- Report G0 items 1, 2, 4 and K: 4.5/5.2 GB, "10 sourced rows", "23 of 24 fixed" corrected.
- Report J open question 7: now covers 71 unsourced + 24 secondary.
- Master 24, 25, 26; Technical Decisions 4.7, 4.12, 7.1, 8.6, 9.2, 9.3: figures and "TO VERIFY" wording aligned.
- Version labels 1.3 to 1.3.1: moodboard, architecture, sitemap, ERD (dbml), architecture notes, ERD notes, PostgreSQL guide, workbook.
- All PDFs re-read by text search for sizes (35/20 MB), counts (62 tables, 51 tests, 12 modules, 26 sections, 20/30/50, 25/25) and versions.

## v1.3 (correction round, 2026-12-03)

File names carry the version (_v1.3). Paths are relative to the package root. v1.2 files are in `_archive_v1.2`, v1.0 files in `_archive_v1.0`. Status: NOT approved. Stage 02 not started.

### Item 1: File-size numbers

- Problem confirmed: the Technical Decisions storage estimate (7.1) used 50 MB per Level 5 car and 25 MB per Level 4 car, while the limits in section 8 are 35 MB and 20 MB. The estimate was wrong against its own limits.
- Fixed: 7.1 now uses 35 MB and 20 MB (20 Level 5 cars: 700 MB for full models; 30 Level 4 cars: 600 MB), total about 4.5 GB (about 5.2 GB if Medium and Low files add half again). Master section 24 states the same limits. The 10 GB Cloudflare R2 free tier still covers it.
- Verify: Technical Decisions 7.1 and 8; Master section 24.

### Item 2: Market and competitor analysis

- New: Master section 25. Rows for 3DTuning, Porsche, BMW USA configurators, eBay Motors and RockAuto parts, Summit Racing, Reddit r/cars and Bring a Trailer. Every row has a URL and access date 2026-12-03. Section 25.2 lists what we do differently. Limits and what is UNVERIFIED are stated in 25.3.
- Verify: open each URL; the Source column says what the page showed.

### Item 3: Legal and licensing checklist

- New: Technical Decisions section 9 (16 checks for images, 3D models and logos; the manufacturer media terms of the first 5 Hero cars read from the manufacturers' own pages; clearable source types). Summary in Master section 26. Not legal advice. All five manufacturers allow press images for editorial use only, so no image, model or logo is cleared for the platform yet.
- Verify: the URLs in 9.2 and 9.3.

### Item 4: Generations marked TO VERIFY

- 24 cars carried TO VERIFY in v1.2. 23 now have a generation code from a public secondary source (named in the Plan 100 notes). The McLaren 600LT (Level 1) stays TO VERIFY. Levels are unchanged: 20 / 30 / 25 / 25, Hero 5.
- Verify: workbook, sheet Plan 100, search "TO VERIFY": one row (V088).

### Item 5: Re-read and contradictions

Both large PDFs were re-read as text in full. Fixed: realism listed as open in master 11 (decided: Level B); master 9 required images for all vehicles (Level 1 has none); master 5 text about competitor analysis; load target 5 s (master 16) vs 3 s (tech 8); "Tier A/B/C" vs the v1.1 removal of tiers (now Class A/B/C); repo "not created" in tech 4.12 (it exists, 8 issues); tech 4.5 wording; G-Class and Huracan notes in 8.6; "60 tables" in the architecture notes (62); the two different "12 modules" lists (mapping table added to the architecture notes; the mapping is my own inference, check it before building). Rendered pages viewed: master 14 to 17, tech 12 and 22 to 27, report page 4, workbook values recalculated and checked. Other pages were not re-viewed.

### Item 6: CHANGELOG and report

- This file and the completion report (G0, K) updated. GitHub issues #1 to #8 got a comment with the v1.3 changes; their original text still says v1.2 in places because issue bodies cannot be edited with the available tools.

### Still unverified

Trademark register searches; local-law review; Reddit subscriber figure; competitor Arabic support; the 23 generations (secondary sources); McLaren 600LT; storage parts counts and all 3D costs; Realism numbers (none measured); Blender FAQ statement; tool licences listed UNVERIFIED in tech 7.3; Windows run of the guide.

### Assumptions

Storage uses the maximum limits plus an unverified parts assumption. The market analysis covers a handful of public pages. Product name stays TBD.

---

## v1.2 (final patch, 2026-12-03)

File names carry the version (_v1.2). Paths are relative to the package root. v1.0 files are in `_archive_v1.0`.

### Item 1: Realism Standard

- Technical Decisions Document: new section 8 with 8.1 quality tiers A/B/C (triangles, texture size, max compressed GLB, FPS on a mid-range phone and a laptop, load time on 4G), 8.2 Three.js material approach (PBR, car paint, glass, chrome, carbon, leather, tires, brake discs, HDRI, shadows, reflections, tone mapping, colour management, each with a cost and a fallback), 8.3 automatic High/Medium/Low ladder with user override, 8.4 acceptance checklist with 18 checks for every Level 4 and 5 car, 8.5 Hero Car Spike plan for Stage 02 with go/no-go criteria, 8.6 review of the first 5 Hero cars (kept: BMW M4 G82, Porsche 911 992, Nissan GT-R R35, Toyota GR Supra A90, Ford Mustang S550; two notes), 8.7 link to Plan 100. The 3D cost line in section 7 now says it is a guess until the first Hero car is done.
- Master Document: new section 24 "Realism Standard (summary)". Section 9 updated.
- Workbook: Plan 100 has a new column "Realism priority": Hero 5, Standard 45, Later 50 (formula summary on the sheet).
- All numbers are PROPOSED targets, not measurements. Sources checked 2026-12-03 are in section 8.
- Files: 06_TECHNICAL_DECISIONS/TECHNICAL_DECISIONS_DOCUMENT_v1.2.pdf/.docx, 00_PROJECT_DOCUMENTATION/MASTER_PROJECT_DOCUMENT_v1.2.pdf/.docx, 05_VEHICLE_DATA_STRUCTURE/INITIAL_VEHICLE_DATA_STRUCTURE_v1.2.xlsx.
- Verify: open the technical PDF at section 8 and count the checklist rows (18). In the workbook, Plan 100, column H, summary block "SUMMARY BY REALISM PRIORITY" shows 5 / 45 / 50. Your earlier check was right: v1.1 contained the word "realism" only 3 times in each document.

### Item 2: Level 2 enforcement

- Trigger `vcfg_level_guard` now rejects `content_level` 2 or higher unless the vehicle has a published `vehicle_images` row (same production year, trim empty or equal) whose licence is verified, allows commercial use and has evidence. Level 3 or higher also needs an approved published 3D model (as in v1.1). Values outside 1 to 5 are passed on so the CHECK `ck_vcfg_content_level` rejects them. View `v_content_level_violations` has a new reason column. Limit: unpublishing the last photo of a level 2 car is only reported by the view, not blocked.
- Tests (51 total, was 45): level 2 without photo rejected; level 2 with an unverified-licence photo rejected; level 2 with an approved licence but a draft photo rejected; level 2 with a published approved photo accepted; levels 0 and 6 rejected by `ck_vcfg_content_level` with the trigger enabled and again with the trigger DISABLED (message must name the CHECK); level 3 without 3D rejected; level 4 with photo and 3D accepted.
- Files: 04_DATABASE_DESIGN/DATABASE_SCHEMA_postgres_v1.2.sql, DATABASE_ERD_v1.2.dbml/.pdf/.png (section 3b), constraints.sql, constraint_tests.sql, CONSTRAINT_TEST_RESULTS.txt, erd_pages.
- Verify: `grep vcfg_level_guard DATABASE_SCHEMA_postgres_v1.2.sql`; run the two SQL files (guide in the same folder). Your earlier check was right: the v1.1 trigger only checked level above 2, and in v1.1 the level 6 test hit the trigger before the CHECK.

### Item 3: Package cleanup

- All v1.0 files moved to `_archive_v1.0` (same folder layout). Each folder now holds v1.2 files only. No zip inside the package. README starts with a "Current version" line and was rewritten (24 sections, archive, guide).
- Correction of the v1.1 changelog: its statement "no nested zip" was true for the contents of the v1.1 zip (checked: zero zip entries), but it missed what you saw in the Google Drive folder: the folder root held both the v1.0 zip and the v1.1 zip, and v1.0 and v1.1 files sat side by side. In v1.2 the Drive root holds only the v1.2 zip, older files are in `_archive_v1.0` and `_archive_v1.1` folders on Drive (moved, nothing deleted).
- Verify: `unzip -Z1 GLOBAL_AUTOMOTIVE_PLATFORM_Phase01_v1.2.zip | grep -i "\.zip$"` prints nothing; no file outside `_archive_v1.0` contains v1.0 or v1.1 in its name.

### Item 4: Native PostgreSQL test

- Correction: v1.0 and v1.1 said a native server could not be started. That was wrong; I had only tried PGlite.
- Native run: PostgreSQL 16.2 on x86_64 Linux (server bundled in the Python package pgserver 0.1.4). Schema loaded with no error, **51 of 51 tests passed**. Second run on PGlite 0.6.1: 51 of 51.
- **Not run on Windows.** A one-page guide is in 04_DATABASE_DESIGN/NATIVE_POSTGRES_TEST_GUIDE_WINDOWS_v1.2.pdf (and .md): install steps, exact commands, and what success looks like (51 total, 51 passed).
- Verify: CONSTRAINT_TEST_RESULTS.txt lists every test with its reason.

### Also changed

- Version labels updated to v1.2 in the sitemap, architecture, moodboard, explanation, completion report and GITHUB_PROJECT_TASKS.csv.

### Assumptions and Open Questions

See completion report section J. Assumptions: Realism numbers are PROPOSED; the 3D cost range (0 to 84,000 USD for the MVP) is a guess until the first Hero car is done; which cars sit at Level 2 is our proposal. Open: add one non-coupe Hero car? Which test devices for the spike? Will you run the Windows guide? GitHub repository global-automotive-platform still not found (nothing created). Product name TBD. Cars marked TO VERIFY (for example Huracan) are not Hero candidates.

---

## v1.1 (correction round, 2026-12-03)

File names carry the version (_v1.1). Paths are relative to the package root.

## Fix 1: Licenses

- New table `asset_licenses` (id, license_type, source_url, source_name, commercial_use_allowed NOT NULL, modification_allowed, attribution_required, attribution_text, redistribution_allowed, brand_logo_rights, verification status, verified_by, verified_at, evidence file, notes). `license_id` added to media_assets, assets_3d, vehicle_3d_models (also used for part models), vehicle_images, product_images, and data_sources. Free-text license columns removed. `data_sources` kept.
- Published content needs an approved license: trigger `license_guard` on 5 tables.
- Files: 04_DATABASE_DESIGN/DATABASE_ERD_v1.1.dbml, DATABASE_SCHEMA_postgres_v1.1.sql, DATABASE_ERD_v1.1.pdf and .png (section 3a), 05_VEHICLE_DATA_STRUCTURE/INITIAL_VEHICLE_DATA_STRUCTURE_v1.1.xlsx (sheets Sources, 9 Images and Media, 10 3D Model References, new 13 Licenses).
- Verify: search "asset_licenses" in the DBML; run constraint_tests.sql (tests under "licen").

## Fix 2: Content levels

- Table `content_levels` (1 Info only, 2 Detailed data + photos, 3 3D view-only, 4 Customizable 3D, 5 Full professional model). `vehicle_configurations.content_level smallint NOT NULL DEFAULT 1 CHECK (BETWEEN 1 AND 5)`.
- Enforcement of "level above 2 needs approved license": trigger `vcfg_level_guard` refuses level 3 to 5 unless the vehicle has a published 3D model whose license is verified, allows commercial use and has evidence. A revocation guard blocks revoking a license still used by published content. View `v_content_level_violations` lists breaches.
- T1/T2/T3 replaced by Levels 1 to 5 in the workbook, master document, technical document and report.
- Files: DBML, SQL, ERD PDF (section 3b), workbook (sheets 2, 6, Content Levels, README), 00_PROJECT_DOCUMENTATION/MASTER_PROJECT_DOCUMENT_v1.1._, 08_PHASE_REPORTS/PHASE_01_COMPLETION_REPORT_v1.1._.
- Verify: grep "Tier" in all documents returns nothing; run constraint tests for vcfg.

## Fix 3: Real CHECK constraints

- Written as SQL: generations end_year >= start_year; vehicle_specifications exactly one of value_number/value_text; customization_options reference matches option_type; compatibility_records exactly one scope column; product_reviews rating 1 to 5; likes and favorites exactly one target; follows no self-follow; competitions ends_at > starts_at. `ix_compat_verified_only` is a real partial index.
- Tests: 45 tests, 45 passed (each constraint rejects bad data and accepts good data). Engine: PGlite 0.6.1 (PostgreSQL compiled to WebAssembly) reporting "PostgreSQL 19.0 (PGlite 0.6.1)". (CORRECTED in v1.2: this statement was wrong, a native server was possible. See v1.2 item 4.)
- Files: 04_DATABASE_DESIGN/DATABASE_SCHEMA_postgres_v1.1.sql, constraint_tests.sql (seed script), CONSTRAINT_TEST_RESULTS.txt.
- Verify: `psql -f DATABASE_SCHEMA_postgres_v1.1.sql` then `psql -f constraint_tests.sql`.

## Fix 4: 100-vehicle plan

- Owner rule (3 December 2026), added as given: "Split the 50 Level 1-2 cars as a target of 25 at Level 2 and 25 at Level 1. A car stays at Level 1 unless license-clear photos are confirmed for it. Show the final split in the summary." Level 1 = data and specs only. Level 2 = data plus commercially licensed photos. Level 2 priority goes to cars planned for a later 3D upgrade, so the 25 Level 2 cars are performance models with aftermarket and 3D-upgrade potential. Final split shown in the Plan 100 summary: 20 / 30 / 25 / 25.
- Sheet "Plan 100": 100 rows (id, brand, model, generation, body type, target content level, priority, notes). Brand counts as agreed. 24 generations marked TO VERIFY. No specifications filled. Summary by formula: 20 at Level 5, 30 at Level 4, 25 at Level 2, 25 at Level 1 (50 at Levels 1 and 2); check cell shows OK.
- File: 05_VEHICLE_DATA_STRUCTURE/INITIAL_VEHICLE_DATA_STRUCTURE_v1.1.xlsx.
- Verify: open the sheet, summary at columns J to L.

## Fix 5: Master document

- Sections 21 User journeys (7 journeys with screens and data), 22 Monetization (5 models, supported or new tables), 23 Glossary. Sections 1 to 20 kept.
- File: 00_PROJECT_DOCUMENTATION/MASTER_PROJECT_DOCUMENT_v1.1.pdf and .docx.

## Fix 6: Technical decisions

- New section 7: phased external cost estimate in USD (low and high; Phase 1 planning, MVP with 100 cars, public launch; hosting, storage and CDN, 3D assets, licenses, payment fees, legal review), free-tier limits and the point where each service starts costing money, and license results, each with source URL and date checked (2026-12-03). Unconfirmed items are marked UNVERIFIED. The old disclaimer was replaced.
- File: 06_TECHNICAL_DECISIONS/TECHNICAL_DECISIONS_DOCUMENT_v1.1.pdf and .docx.

## Fix 7: Diagrams

- Both .drawio files: every connector is glued to a source and a target shape (sitemap 160 of 160, architecture 39 of 39). Sitemap marks Cart, Checkout, Orders, Seller Dashboard and Order Tracking (and their subpages) as LOGIN required. Seller Dashboard added to module E. PNG and PDF re-exported. Architecture uses the table name compatibility_records.
- Files: 01_SITEMAP/COMPLETE_SITEMAP_v1.1._, 02_SYSTEM_ARCHITECTURE/SYSTEM_ARCHITECTURE_v1.1._.
- Verify: open the .drawio in diagrams.net and drag a box; the lines follow.

## Fix 8: Package

- Root README.md added (deliverables, folder map, version, how to open). The v1.1 zip itself held no nested zip, but see the v1.2 correction below: the Google Drive folder did. Terms "YOUR CAR page" and "Google Drive links" explained in README.md and completion report section I.
- Also updated: moodboard version label (v1.1), GITHUB_PROJECT_TASKS.csv.

## Assumptions and Open Questions

See the completion report, section J. In short: the 25/25 split of Levels 1 and 2 is now an owner decision (which cars sit at Level 2 is our proposal); 24 generations are TO VERIFY; cost items marked UNVERIFIED; tests ran on PGlite; Seller Dashboard page was added; GitHub repository global-automotive-platform not found with the connected account (nothing created); product name TBD.

## v2.0 Stage 02 amendments (2026-12-03)

Stage 02 built the Phase 01 plan. These are the places where the build changed a document, listed per change with file and section. Full text: docs/DECISIONS-STAGE-02.md and docs/stage-01-v2.0/ in the repo.

1. 3D cost guess replaced. 06_TECHNICAL_DECISIONS/TECHNICAL_DECISIONS_DOCUMENT, section 7.1, table row "3D assets (buy or commission)": "0 to 84,000 UNVERIFIED" replaced by the Stage 02 spike estimate, 7 to 13 hours of work per catalogue car (PROPOSED; price not verified, no vendor quotes could be verified). The adjacent "0 to 40,000 UNVERIFIED" column is marked superseded, same guess family. Master document: same note added in the v2.0 amendments section.
2. New v2.0 amendments section (section 10 in Technical Decisions, appended in Master): D-02-01 button colour #1F57E0 (was #2F6BFF, failed AA at 4.49:1 measured), D-02-02 the real v1.3.1 schema is migration 0001 byte for byte, D-02-03 new table auth_sessions (migration 0002), D-02-04 node-pg-migrate with raw SQL, D-02-05 seed is content level 1, D-02-06 seed values only manufacturer-printed numbers.
3. Fonts (Stage 02.1): Cairo 3.130, Inter 4.001, Space Grotesk 2.000 self-hosted WOFF2, OFL-1.1; Barlow Condensed dropped. Recorded in the repo licence table.
4. Files changed: 06_TECHNICAL_DECISIONS/TECHNICAL_DECISIONS_DOCUMENT_v2.0.docx (section 7.1 table + new section 10), 00_PROJECT_DOCUMENTATION/MASTER_PROJECT_DOCUMENT_v2.0.docx (new amendments section). No other Phase 01 file changed; v1.3.1 files remain the approved record.
