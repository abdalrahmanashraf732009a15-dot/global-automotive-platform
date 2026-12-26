# M1 Final Report — corrected, 2026-12-26

**A correction dated 2026-12-26, written into this file in place.** It announces no change to the M1
version and no new document: the text of 2026-12-15 stays in the history one `git log -p -- docs/reports/m1-final-report.md` away, and every figure below
carries the date and the source it was read from.

**Base:** `feat/vision-phase-a` at `52f04d473691346c2e4c4c512a0fac30c3c75125`, read 2026-12-26.
**Scope:** this file only. No code, no data, no migration, no display state, no licence record.

## Evidence classes used here

| Class                        | Meaning                                                                                                                                                        |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A — artifact at a commit** | A file or code path read at a named commit on a named date. It says what the tree holds there, and nothing about a deployment, a database or an admin console. |
| **H — historical record**    | A number read from a committed file at a named commit and date. Not a claim about now.                                                                         |
| **S — statement**            | A person's statement with its channel and time. Not a measurement.                                                                                             |
| **R — review ruling**        | A decision taken in review. Not a measurement, and not evidence that a target was met.                                                                         |
| **O — open**                 | No record in the sources available. Recorded as open. Never written as "did not happen".                                                                       |

Nothing below was read from a live database or an admin console. The one live reading in this document
is the public HTML sample in §5, and it is labelled there as what it is.

## 1. Delivery: eight work packages tracked by a pull request

Read from the GitHub API on 2026-12-25 and carried from revision 3 of this report; not re-read on
2026-12-26. Eight work packages have a merged pull request with a merge commit:

| WP   | PR   | Merge commit                               | Note                                                               |
| ---- | ---- | ------------------------------------------ | ------------------------------------------------------------------ |
| 0010 | #185 | `b143fddf79b65512c99a1801eb6820c561fa5da5` | the order named #174, which was open and unmerged as of 2026-12-25 |
| WP2  | #186 | `1fc76717390e41d19be1659322e0011ece2211de` |                                                                    |
| WP3  | #187 | `a4d0632c02155040f82f4f6becb685bbcadd30be` |                                                                    |
| WP4  | #189 | `3680bf027840389542c6bfe654fbcbb82562c6b8` |                                                                    |
| WP7  | #188 | `c85f092dd8b45ce0eee42484ce86103bc147b5c0` |                                                                    |
| WP8  | #190 | `c55ecc51dd0afc9e4bd9bc9a8cad1c01f17b7521` |                                                                    |
| WP9  | #192 | `578468a59f017ec455b14943df81aedfa1846896` | documentation work package                                         |
| WP10 | #195 | `ad1560b0114ec31098ded56ea1866a55aa299bfd` | the order named #195 for WP13; WP13 is #200 (`b3516c11`)           |

The earlier line "11 WPs delivered (0010 + WP2-WP11)" is withdrawn: three of those eleven have no pull
request, so the count of delivered work packages that can be traced to a merge is **eight**.

## 2. WP5, WP6 and WP11 — open, with no closure evidence

| WP   | State                                                                | What was searched (2026-12-25)                                                                              | What would close it                                                                                                      |
| ---- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| WP5  | **open (O)**                                                         | pull-request titles across the repository; commit subjects and bodies on `feat/vision-phase-a` — no mention | a commit on phase-a that achieves WP5's goal, or a formal reopening that names a scope, acceptance criteria and an owner |
| WP6  | **open (O)** for delivery; its original target is withdrawn (see §3) | the same two searches — no mention                                                                          | a commit on phase-a that delivers a stated replacement target                                                            |
| WP11 | **open (O)**                                                         | the same two searches — no mention                                                                          | a commit on phase-a that achieves WP11's goal, or a formal reopening as above                                            |

**No formal reopening record was found in the named sources** for any of the three: no document under `docs/` names WP5, WP6 or
WP11 with a scope, acceptance criteria and an owner. Absence of a mention is not evidence that the work
was not done inside other changes, and it is not evidence that it was.

## 3. WP6's original target — not met, then cancelled

| Item                                                      | State                                                                                                                                                                                                                                              |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The original seed target (50 models / 200 configurations) | **not met, then cancelled.** It is not a current target and is not used here as a measure of delivery.                                                                                                                                             |
| What replaces it                                          | the stage-one catalogue targets. This correction asserts **no figure** for them: no approved figure with a date and a source is in the repository.                                                                                                 |
| A sentence in an older report                             | `docs/reports/api-hardening.md` says "the project target is ≥300 models and then thousands of configurations" (A, at the commit named above). It is a sentence in an API-hardening report, not an approved target, and it is not used here as one. |

## 4. Catalogue and the two hundred

| Item                                               | State                                                                                                      | Evidence                                                           |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Configurations in the repository seed              | **5**                                                                                                      | A: `packages/db/src/seed.ts`, one configuration per seeded vehicle |
| "200 configurations"                               | **a historical target, not an achievement.** Withdrawn as a delivery figure.                               | R                                                                  |
| Admin review of configurations                     | **scope: the five seeded configurations** (the owner's decision on the review's scope), not 200            | R; A: the seed                                                     |
| Whether the admin review of those five is complete | **not established** — no record of a review in the sources available                                       | O                                                                  |
| Manufacturer, brand and model counts               | **not asserted here**: the undated figures are removed and no dated measurement replaces them in this file | —                                                                  |

## 5. Images

### 5.1 The committed configuration, as a state at a commit

| Commit                                                  | Displayed                                                                                                                                                                                | Evidence                                                                                                                                            |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `4474caf` — 2026-12-15                                  | **3 of 16**                                                                                                                                                                              | H: `apps/web/src/data/image-display.json` **at that commit** (three records say `displayed`), the committed configuration and not a database record |
| `2b657e3d996350cc784664d594452a9c1ad05672` — 2026-12-25 | **4 of 16**                                                                                                                                                                              | H: the same file                                                                                                                                    |
| `52f04d473691346c2e4c4c512a0fac30c3c75125` — 2026-12-26 | **4 of 16** (`studio-stage-hero`, `cars-pass-images`, `studio-wheel-images`, `img-home-hero-render-v7`), file SHA-256 `4d3fb7dc372c3adcf638d6a0e1c7030fd2f65e551b46dedacb59f0eea2bded78` | H: the same file                                                                                                                                    |

That is a **configuration** figure. The display source the pages read is `media_assets`, and **no read
of `media_assets` is available to this correction** (O). The earlier line "Images: 0 displayed" does not
match the 15 December snapshot and is withdrawn.

### 5.2 The review ruling

| Asset                     | Classification                                                                                                 |
| ------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `studio-stage-hero`       | **displayed**, conditional on a documented person and the 840 reference; the condition is not established here |
| `studio-wheel-images`     | **displayed**, same condition; not established here                                                            |
| `cars-pass-images`        | **`not_displayed`** — a new target                                                                             |
| `img-home-hero-render-v7` | **`not_displayed`** — a new target                                                                             |

The ruling is the only derived item in this section. It does not state that a target is met in a
committed configuration, and it makes no claim about a live site.

### 5.3 The public HTML sample at `52f04d47`

The reviewer measured the public site at `52f04d473691346c2e4c4c512a0fac30c3c75125` and recorded the
result in a JSON document, digest `1bd74e9379298e45504434808846abf03236bb90e619c7a88b670bda50b0f3e8`,
written 2026-12-26T01:09:48.454478Z. Its scope, in its own words: _public HTML and its image attributes
only; no interaction or claim about role-only or unmeasured routes._

| Measure                                       | Value                             |
| --------------------------------------------- | --------------------------------- |
| pages                                         | 14                                |
| pages carrying a known registry key           | 7                                 |
| distinct registry keys in the HTML            | 5 (of the 199 the registry lists) |
| distinct `cars-pass` URLs in the HTML         | 15                                |
| distinct `cars-pass` URLs in image attributes | 10                                |

**What this is:** HTML sample evidence from a public deployment at that build. **What it is not:** a
`media_assets` read, a full-scope measurement, or evidence that any asset's display state was corrected
or disabled.

## 6. The 18 legacy seed rows

| Item                                                | State                                                                    | Evidence                                                                                                        |
| --------------------------------------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| The migration                                       | present                                                                  | A: `packages/db/migrations/0027_seed_backfill.sql`                                                              |
| The recorded decision                               | present                                                                  | A: `docs/architecture/decisions.md`, D20 — the decision describes behaviour under a stated condition, not a run |
| That they were handled and returned to `unverified` | **S — the owner's statement on Telegram, 25 December, 21:30:19 (Cairo)** | recorded with its channel and time, and no more than that                                                       |
| A read-back of an actual run                        | **not established**                                                      | the migration and the decision describe behaviour under a stated condition; neither is a record of a run        |

The statement and the absent read-back are two separate facts. The earlier line "18 legacy seed rows
deferred to M2" is withdrawn.

## 7. Metrics

| Metric                         | Entry                                                                                                                                                         |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Work packages with a merged PR | 8                                                                                                                                                             |
| WP5 / WP6 / WP11               | open, no closure evidence, no formal reopening record                                                                                                         |
| Configurations (seed)          | 5                                                                                                                                                             |
| The "200"                      | a historical target, not an achievement                                                                                                                       |
| `verification_audit`           | **not established — no figure with a dated source.** The earlier figure is withdrawn; `packages/db/src/seed.ts` contains no insert into `verification_audit`. |
| Images                         | configuration 3/16 on 2026-12-15, 4/16 on 2026-12-25 and 2026-12-26 (H); `media_assets` not read (O)                                                          |
| 3D, Arabic search              | out of scope of this correction; carried from the WP7 and WP4 reports as of their own dates                                                                   |

## 8. Provenance

| Claim                                                     | Source                                                                                                                                       | Class |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| eight WPs with merged PRs and merge commits               | GitHub API, read 2026-12-25, carried from revision 3                                                                                         | A     |
| WP5 / WP6 / WP11 unnamed in PR titles and commit messages | the same read, 2026-12-25                                                                                                                    | O     |
| no formal reopening record for the three                  | search of `docs/` on 2026-12-26 for reopen/formal reopening                                                                                  | O     |
| seed = 5 configurations                                   | `packages/db/src/seed.ts` at `52f04d47`                                                                                                      | A     |
| 3/16 on 2026-12-15, 4/16 on 2026-12-25 and on 2026-12-26  | `apps/web/src/data/image-display.json` at `4474caf`, `2b657e3d`, `52f04d47`, read from each commit's own file and not from a database record | H     |
| the four-asset classification                             | review ruling                                                                                                                                | R     |
| the public HTML sample                                    | the reviewer's JSON, digest `1bd74e93…f3e8`, observed 2026-12-26T01:09:48Z at `52f04d47`                                                     | A     |
| `media_assets` unread                                     | no read path available to this correction                                                                                                    | O     |
| 0027 and D20                                              | `packages/db/migrations/0027_seed_backfill.sql`, `docs/architecture/decisions.md` at `52f04d47`                                              | A     |
| the 18 rows handled and returned to `unverified`          | the owner's statement on Telegram, 25 December, 21:30:19 (Cairo)                                                                             | S     |
| no `verification_audit` insert in the seed                | `packages/db/src/seed.ts` at `52f04d47`                                                                                                      | A     |

## What this correction did not do

It read no database, no deployment beyond the public HTML sample above, and no admin console. It changed
no code, data, migration, display state or licence record. It closed no open item and added no figure of
its own.
