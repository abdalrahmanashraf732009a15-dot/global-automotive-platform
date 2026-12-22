# WP45b post-merge audit — order 1 of 5

Audit date: 2026-12-19 (Africa/Cairo). This is a post-merge audit of the WP45b service-centre work as it
stands on `feat/vision-phase-a`. It does not re-open or re-run #252 or #261, and it changes no catalogue
row. The historical report [`m2-wp45b-centers-report.md`](./m2-wp45b-centers-report.md) is kept as it was,
with the corrections this audit required applied in place and marked.

**Historical snapshot.** Every number, SHA and piece of evidence in this report is the state measured on
19 December 2026 and is left exactly as it was measured. The numbers are not restated and not updated: they
are a record of that date, not a claim about the current state of the repository.

## STATUS: PARTIAL

Every acceptance item in the order is evidenced below except one: one identity question about #252 is open
(section C, finding C-1). The audit branch `audit/wp45b-post-merge-step-1` is published on origin at
`08f7e02c3b65f1248b55c1d528665a6bfd371318`; when it was pushed is not known. Nothing was merged, deployed
or rebased.

## Machine-readable fields

```text
STATUS: PARTIAL
MERGED_PHASE_A_SHA: 84b6e87613f631df06312e5b1715f9b93c7dce6e
MERGED_TREE_SHA: 5f53925b576ea479b90a25f530b970aa0a6a5873
WP45B_MERGE_SHA: 3962ffb233232ffce14c34043d724c99b401c133 (branch head), 605bd3f2daf3f503ed010a3ae676484d2807f783 (branch tip before the base merge)
AUDIT_COMMAND: pnpm --filter @gap/db exec tsx ../../scripts/service-centers/audit.ts
AUDIT_RESULTS: total 100 · complete 62 · incomplete 38 · placeholders 0 · address 98 · phone 92 · city 99 · hours 66 · nameAr 60 · cityAr 97 · nameArSourced 9 · nameArNeedsReview 40
COUNT_RECONCILIATION: 100 = rows in the source · 62 = rows with all four fields · 38 = 100 - 62 · 43 = the old #252 package size · 57 = 100 - 43 arithmetic, not a count of centres
NINE_ADDRESS_ROWS: not reproducible as stated; 9 is reachable only by an unpublished exclusion rule. Rules that are written down give 16 (address lacks city) and 18 (Arabic name lacks the city) on 7411ebba
README_AUDIT_MISMATCH: 5 statements corrected; the counts themselves match the tool exactly
FILES_CHANGED: docs/reports/wp45b-post-merge-audit-step-1.md (new) · docs/reports/m2-wp45b-centers-report.md · scripts/service-centers/README.md · docs/evidence/wp45b-post-merge/*.json (5 new)
COMMITS: see section I
TESTS: pnpm test:centers 18/18 pass · tsc exit 0 · eslint clean · prettier clean · audit.ts exit 0 (all on 84b6e876)
CI: run 50521963411 (ci.yml) success 8/8 on 84b6e876 · 50521963421 Data CI success · 50521963408 a11y success · 50521963419 3D optimizer success
OPEN_FINDINGS: 9 (section H), plus 2 raised by this audit (section C, section F)
```

---

## A. The merged state as it is now

Checked against GitHub on 2026-12-19 21:25 EET and against a fresh clone of the repository.

| Ref                              | SHA                                        | What it is                                                                |
| -------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------- |
| `refs/heads/main`                | `5eee7594556e7cd2fbcfbcad1e25c8d3243bd4a7` | unchanged; no commit from this work is on it                              |
| `refs/heads/feat/vision-phase-a` | `84b6e87613f631df06312e5b1715f9b93c7dce6e` | the merge commit of #261; current phase-a head                            |
| `refs/heads/fix/wp45b-review`    | `3962ffb233232ffce14c34043d724c99b401c133` | the branch #261 merged; still exists at that SHA                          |
| PR #261                          | closed, merged                             | `merged_at` 2026-12-19T18:12:15Z, merge commit `84b6e876`                 |
| PR #252                          | closed, merged                             | `merged_at` 2026-12-19T18:12:16Z, `merge_commit_sha` `7411ebba` — see C-1 |
| PR #252 head branch              | `feat/m2-wp45b-centers-100`                | head `7411ebba61552f11eace923488da75e7bee77d08`                           |

## B. Git identity of every commit in the chain

| Commit     | Author                                           | Committer                             | Date                      | Subject                                                                                 |
| ---------- | ------------------------------------------------ | ------------------------------------- | ------------------------- | --------------------------------------------------------------------------------------- |
| `605bd3f2` | Instinct Agent `<agent@instinct.com>`            | Instinct Agent `<agent@instinct.com>` | 2026-12-19 14:54:55 +0200 | feat(data): Arabic names from the brands' own Arabic pages, and the rows that have none |
| `3962ffb2` | Instinct Agent `<agent@instinct.com>`            | Instinct Agent `<agent@instinct.com>` | 2026-12-19 19:41:05 +0200 | Merge feat/vision-phase-a (406f9c80) into fix/wp45b-review                              |
| `84b6e876` | `abdalrahmanashraf732009a15-dot` (GitHub handle) | same                                  | 2026-12-19 20:12:14 +0200 | Merge pull request #261 from …/fix/wp45b-review                                         |
| `7411ebba` | Instinct Agent `<agent@instinct.com>`            | Instinct Agent `<agent@instinct.com>` | 2026-12-19 11:27:13 +0200 | docs(service-centers): record the CI results of the merged head                         |
| `406f9c80` | `abdalrahmanashraf732009a15-dot` (GitHub handle) | same                                  | 2026-12-19 19:40:57 +0200 | Merge pull request #251 …                                                               |

For `84b6e876` and `406f9c80` the GitHub API returns the author field `abdalrahmanashraf732009a15-dot`; how
the merge was performed (web UI, API or command line) is not determinable from that field. No commit in this
chain is authored `sandbox`.

## C. SHA comparison, before and after the merge

| Position                             | Commit                                     | Tree                                       |
| ------------------------------------ | ------------------------------------------ | ------------------------------------------ |
| Branch tip before the base merge     | `605bd3f2daf3f503ed010a3ae676484d2807f783` | `bb945673ed73e0aa1c44c45cb5d807eb617c93ea` |
| Branch head after merging phase-a in | `3962ffb233232ffce14c34043d724c99b401c133` | `5f53925b576ea479b90a25f530b970aa0a6a5873` |
| Merge into phase-a                   | `84b6e87613f631df06312e5b1715f9b93c7dce6e` | `5f53925b576ea479b90a25f530b970aa0a6a5873` |

- `3962ffb2` has parents `605bd3f2` and `406f9c80`. `84b6e876` has parents `406f9c80` and `3962ffb2`.
- `605bd3f2` is an ancestor of `84b6e876`; so is `3962ffb2`.
- The tree of the merge (`5f53925b`) is identical to the tree of the reviewed branch head (`3962ffb2`).
  The merge into phase-a therefore added nothing and dropped nothing: what was reviewed is what was merged.
- The two tree claims in the order re-check as stated: `27c2d293` has tree `ddd34b10ef81bfcfe06e68cac89066e02bd31173`,
  and `84b6e876` has tree `5f53925b576ea479b90a25f530b970aa0a6a5873`.
- `git diff 605bd3f2 84b6e876 -- scripts/service-centers docs/reports/m2-wp45b-centers-report.md packages/db/migrations/0040_service_centers_city_ar.sql`
  is empty. The WP45b files on the merged head are byte-identical to the reviewed branch.

The 14 files #261 put on phase-a (`git diff --name-status 406f9c80 84b6e876`):

```text
M  docs/migrations-numbering.md
A  docs/reports/m2-wp45b-centers-report.md
A  packages/db/migrations/0040_service_centers_city_ar.sql
M  packages/db/src/generated/db-types.ts
M  scripts/parts/provenance.ts
M  scripts/service-centers/README.md
A  scripts/service-centers/audit.ts
M  scripts/service-centers/centers.ts
M  scripts/service-centers/seeder.ts
A  scripts/service-centers/source-registry.ts
A  scripts/service-centers/tests/source-registry.test.ts
M  scripts/service-centers/tests/validator.test.ts
M  scripts/service-centers/validator.ts
A  scripts/service-centers/wp45b-data.ts
```

### C-1 — open: #252 has no merge commit of its own on phase-a's first-parent line

#252 has no separate merge commit on the first-parent line of `feat/vision-phase-a`; its content entered
through #261. The `merge_commit_sha` the API returns for #252 (`7411ebba`) has parent `d4619fb3` and is not on
that first-parent line.

## D. `audit.ts` on the merged head

Command, run from a clean worktree at `84b6e876` after `pnpm install --frozen-lockfile`:

```bash
pnpm --filter @gap/db exec tsx ../../scripts/service-centers/audit.ts
```

Raw output saved: [`docs/evidence/wp45b-post-merge/audit-84b6e876.json`](../evidence/wp45b-post-merge/audit-84b6e876.json).
The same command on `605bd3f2` gives a byte-identical JSON
([`audit-605bd3f2.json`](../evidence/wp45b-post-merge/audit-605bd3f2.json)) — expected, since the WP45b files
are identical on the two commits.

| Indicator                  | Reviewer's number on `605bd3f2` | This audit on `84b6e876` | Same? |
| -------------------------- | ------------------------------: | -----------------------: | :---: |
| total                      |                             100 |                      100 |  yes  |
| complete (all four fields) |                              62 |                       62 |  yes  |
| placeholders               |                               0 |                        0 |  yes  |
| address                    |                              98 |                       98 |  yes  |
| phone                      |                              92 |                       92 |  yes  |
| city                       |                              99 |                       99 |  yes  |
| opening hours              |                              66 |                       66 |  yes  |
| cityAr                     |                              97 |                       97 |  yes  |
| nameAr                     |                              60 |                       60 |  yes  |
| nameAr flagged for review  |                              40 |                       40 |  yes  |

Beyond the reviewer's table, the tool also emits: `hoursByScope {service 17, branch 49}`, `multiBrand 17`,
brand counts (Toyota 18, Kia 19, Renault 21, Chery 18, Hyundai 13, Ford 8, BMW 7, Mitsubishi 7, Changan 5,
Haval 5, Opel 4, Mazda 3, Honda 2; 130 brand attributions over 100 rows), 21 registered sources
(17 `official_dealer`, 1 `operator_site`, 3 `google_maps`), and `missing` — the 38 incomplete rows with the
reason for each null.

No number differs between the two commits, so there is no commit to name for a change: nothing changed.

## E. 43, 57, 100, 62 — the definitions, fixed

| Number | What it is                                                                                                                          | What it is not                                                                                                             |
| -----: | ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
|    100 | rows in the WP45b source file (`scripts/service-centers/wp45b-data.ts` + `centers.ts`), each a real site read from a published page | it is not 100 completed or documented centres, and not 100 verified records — every row is `in_review`; none is `verified` |
|     62 | rows that carry address, phone, city and opening hours at once (`audit.ts` `complete`)                                              | it is not a count of verified sources                                                                                      |
|     38 | `100 - 62`; rows with at least one explained null (`audit.ts` `incomplete`)                                                         | it is not a data-quality score                                                                                             |
|     43 | the size of the earlier package in PR #252                                                                                          | it is not the current count of anything                                                                                    |
|     57 | `100 - 43`, arithmetic only                                                                                                         | it is not a count of missing service centres                                                                               |

Where these are now written: the README states 100 / 62 / 38 and names 43 and 57 only as the superseded
package; the report states 100 / 62 / 38 and calls 57 arithmetic. No document in the tree now presents 43 as
current or 57 as a number of centres.

## F. The "9 rows with non-matching addresses"

### What the number actually is

The only place the number 9 appears is the reviewer's fix pack of 2026-12-19 13:55 (Instinct-to-Instinct
message `peermsg-32KKBRW3RX9JS9VW5F412GM879`), in one line: nine rows where the Arabic place differs from
the `city` field. No row list, no rule, and no commit accompanies it. Neither the README nor
`m2-wp45b-centers-report.md` at any commit states "9 rows"; both state 2 rows without an address (Toyota
Sharm El Sheikh, Ford Al Aksa), which the tool confirms (`address 98`).

So the number in the order is the reviewer's line, restated as "non-matching addresses". The two are not the
same check: one compares an Arabic name's place component to `city`, the other compares the `address` field
to `city`.

### The rules that can be applied, and what they give

Both rules below are mechanical and are in
[`docs/evidence/wp45b-post-merge/address-rules.json`](../evidence/wp45b-post-merge/address-rules.json), row by row,
for `7411ebba` (the head the reviewer audited) and `84b6e876` (the merged head). Arabic comparison folds
alef forms, ta marbuta and diacritics; Latin comparison is case- and punctuation-insensitive.

| Rule                                                      |                                      `7411ebba` |           `84b6e876` |
| --------------------------------------------------------- | ----------------------------------------------: | -------------------: |
| A — the `address` value does not contain the `city` value |                                              16 |                   15 |
| B — `nameAr` does not contain the Arabic name of `city`   | 18 (16 + 2 rows whose city has no Arabic value) | 26 (24 + the same 2) |

Neither rule gives 9. A third reading — "the Arabic place names a different locality", excluding districts
that belong to the named city and excluding spelling variants of the same name — does give 9 on `7411ebba`,
but only because the exclusions were chosen after seeing that the target was 9. Under other defensible
exclusions the same reading gives 11 or 13. That is a fitted number, not a reproduced one.

### The nine rows under that fitted reading, and why each is in it

| Row                                                 | `city`     | Arabic place in `nameAr` | Why it is flagged                              |
| --------------------------------------------------- | ---------- | ------------------------ | ---------------------------------------------- |
| Kia Service Center - Sheikh Zayed                   | Giza       | الشيخ زايد               | the site is in Sheikh Zayed; `city` says Giza  |
| BMW Center Kattameya                                | Maadi      | القطامية                 | `city` says Maadi; the name says Kattameya     |
| Diamond Motors Abo Rawash (Mitsubishi)              | Giza       | أبو رواش                 | the site is Abu Rawash; `city` says Giza       |
| Chery Service Center - GB-Katameya                  | New cairo  | القطامية                 | `city` says New Cairo; the name says Kattameya |
| Chery Authorized Service Center - Abo Al Fotouh K28 | Abu Rawash | أبو الفتوح، كيلو ٢٨      | operator and kilometre marker, no locality     |
| Chery Authorized Service Center - New Car service   | Ismailia   | نيو كار                  | operator name only, no locality                |
| BMW Center Motor City                               | Kattameya  | موتور سيتي               | operator name only, no locality                |
| BMW Center Glory Square                             | Kattameya  | جلوري سكوير              | operator name only, no locality                |
| Toyota Egypt - Joseph Tito                          | Cairo      | جوزيف تيتو               | operator name only, no locality                |

Four of the nine are a real place contradiction. Five are the operator's name standing where a place would
go — a naming convention, not an address error. The single number mixes two different defects.

### Where the problem actually is

- **The definition.** "Non-matching address" has no definition in the order, the README or the tool. The
  README explicitly allows an address to be "a published landmark or plus code", which is why 15–16 rows
  have an address that does not repeat the city. Kia Madinaty's plus code was the one case the reviewer
  named, and it was replaced in `845538da` with the published street address
  (`Kia (EIT) - Madeinty, Second New Cairo, Cairo Governorate 4771002`).
- **The tool.** `audit.ts` and `validator.ts` have no address-to-city or name-to-city check at all.
  `validator.ts` only requires that each value is quoted from its page and that normalized addresses are
  unique. So the tool cannot produce the number, cannot confirm it, and cannot refute it.
- **The data.** There is a real core of rows where the Arabic name's place contradicts `city` (4 of the 9
  above), and a larger set where the Arabic name is the operator rather than a place (5 of the 9, and 8 more
  added by the latest revision). Neither is an address problem.

No address was edited and no row was removed in this step.

### F-1 — open: the Arabic-name revision made rule B worse, not better

Adding nine Arabic names from the brands' own Arabic pages raised the count of rows whose `nameAr` does not
contain the Arabic city from 18 to 26: the Toyota Arabic feed prints the operator's name, not the city. This
is a consequence of reading the page rather than translating it, which is the rule the package follows. It is
reported because the next order (addresses) will meet it, and because a reviewer applying rule B after the
fix would see the number grow.

## G. `audit.ts` against the README, statement by statement

| README / report statement                                                                       |            True?            | Evidence                                                                                                                                   |
| ----------------------------------------------------------------------------------------------- | :-------------------------: | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `audit.ts` calculates the report's counts                                                       |             yes             | all ten reviewer numbers reproduced                                                                                                        |
| `audit.ts` "lists every incomplete row"                                                         |             yes             | `missing[]` holds 38 rows with per-field reasons                                                                                           |
| the README's per-row table matches `audit.ts`                                                   |             yes             | 38 rows, same names, same reasons, checked programmatically                                                                                |
| the report's claim that the table "is generated from `audit.ts`, so it cannot drift"            |             no              | nothing generates it; it is hand-written and happens to match today. Wording corrected                                                     |
| "every row whose Arabic name or city is absent … is listed by `audit.ts` in the `arabic` block" |             no              | the `arabic` block holds six counts and no rows. Wording corrected                                                                         |
| `pnpm test:centers` "16 of 16"                                                                  |             no              | 18 tests, 18 pass. Corrected                                                                                                               |
| CI results on `d4619fb3` describe the reviewed head                                             |         misleading          | they describe a pre-review merge; the merged head has its own runs (section J). Corrected with the merged-head runs added and SHA-labelled |
| the README's source table (17 official + 1 operator + 3 Google Maps)                            |             yes             | `evidencePagesByType`                                                                                                                      |
| the README's brand counts                                                                       |             yes             | `brands`                                                                                                                                   |
| "17 sites with evidence for more than one marque"                                               | yes (17 rows, not 17 sites) | `multiBrand 17`; wording left as is, noted here                                                                                            |
| "42 were retained and 58 were added"                                                            |  not checkable by the tool  | historical comparison; no tool output supports or refutes it                                                                               |
| "nine rows gained an Arabic name: seven Toyota, two Mitsubishi"                                 |             yes             | `WP45B_NAME_AR` source keys; `nameArSourced 9`                                                                                             |
| README line 149: "Authorship was not rewritten"                                                 |             no              | the #261 body says the four commits were re-authored to `Instinct Agent` before the first push. Corrected                                  |

## H. The nine open findings, kept open

None of these is closed by appearing in this report. Each carries its current evidence.

1. **40 rows with no Arabic name, flagged `Needs review`.** `audit.ts` `nameArNeedsReview 40`
   (Renault 20, Ford 8, Kia 6, Opel 4, Honda 2). Every one has a written reason in its own `note`. Open:
   the decision whether to accept the English name for them is the reviewer's.
2. **51 old Arabic names with no per-value quote.** `nameAr 60` minus `nameArSourced 9` = 51. They are
   declared as unsourced in the README; no quote was invented. Open.
3. **9 rows with a non-matching or unproven address.** Reproduced only under a fitted rule (section F);
   the written rules give 16 and 18. Open, with the number still unreproducible as stated.
4. **Honda 19811 classified in prose only.** True, and wider than Honda: 16550, 19542, 19269, 16424 and
   19811 are all classified as network lines only inside the free-text `note`. No structured field carries
   the phone kind for any row. Open.
5. **3 rows missing `cityAr`.** BMW Center Almaza, BMW Center North Coast (no Arabic city read) and
   Renault GTZ Motors (no city value at all). `cityAr 97/100`. Open.
6. **`audit.ts` output does not match the README.** Five statements corrected in section G; the counts
   themselves match. Open until the reviewer signs the corrected wording.
7. **The 9-row number is not reproducible.** Confirmed and documented (section F). Open.
8. **README lines 118–125 still point at `d4619fb3`.** Corrected: the historical block is labelled as
   historical and the merged head's own CI runs are recorded with their SHA. Open until reviewed.
9. **Authorship contradiction between the PR body and README line 149.** Corrected in the README to the
   PR body's account (commits arrived `WP45b <wp45b@local>`, were re-authored before the first push, which
   is why the SHAs differ from the bundle's). The owner still decides whether that attribution stands. Open.

## I. Files changed and commits

New:

- `docs/reports/wp45b-post-merge-audit-step-1.md` (this file)
- `docs/evidence/wp45b-post-merge/audit-84b6e876.json`
- `docs/evidence/wp45b-post-merge/audit-605bd3f2.json`
- `docs/evidence/wp45b-post-merge/rows-7411ebba.json`
- `docs/evidence/wp45b-post-merge/rows-84b6e876.json`
- `docs/evidence/wp45b-post-merge/address-rules.json`

Corrected in place, history kept:

- `scripts/service-centers/README.md` — merge state, CI section, test count, the `arabic`-block claim,
  the authorship line.
- `docs/reports/m2-wp45b-centers-report.md` — merge state, the "generated from audit.ts" claim.

No catalogue row, address, validator rule or migration was changed. No code was changed.

Commits: two commits on branch `audit/wp45b-post-merge-step-1`, based on `84b6e876` and authored
`Instinct Agent <agent@instinct.com>` — the audit itself, then the wording corrections requested in review.
Nothing was rewritten. The branch is not on `main`, not on `feat/vision-phase-a`, and not merged. That
branch is published on origin at `08f7e02c3b65f1248b55c1d528665a6bfd371318`; when it was pushed is not
known.

## J. Tests and evidence

All runs on `84b6e87613f631df06312e5b1715f9b93c7dce6e`, in a worktree of that commit after
`pnpm install --frozen-lockfile --ignore-scripts`.

| Command                                                                         | Result                                        |
| ------------------------------------------------------------------------------- | --------------------------------------------- |
| `pnpm test:centers`                                                             | 18 tests, 18 pass, 0 fail, 0 skipped (708 ms) |
| `pnpm --filter @gap/db exec tsc -p ../../scripts/service-centers/tsconfig.json` | exit 0, no output                             |
| `pnpm exec eslint scripts/service-centers`                                      | clean                                         |
| `pnpm exec prettier --check 'scripts/service-centers/**/*.{ts,md}'`             | clean                                         |
| `pnpm --filter @gap/db exec tsx ../../scripts/service-centers/audit.ts`         | exit 0, JSON as in section D                  |

CI on the merged head, from the GitHub API (not transferred from any other SHA):

| Workflow      |         Run | Result               |
| ------------- | ----------: | -------------------- |
| CI (`ci.yml`) | 50521963411 | success, 8 of 8 jobs |
| Data CI       | 50521963421 | success              |
| Accessibility | 50521963408 | success              |
| 3D optimizer  | 50521963419 | success              |

The eight CI jobs: Lint/format/types · Dataset invariants · Database (migrations, 87 constraint tests,
rollback, seed) · API tests with the 80% coverage gate · Web build + Storybook · docker compose ·
axe WCAG + Lighthouse · Admin console e2e.

## What this audit did not do

It did not merge, deploy, rebase, force-push, rewrite history, touch `main`, or open a replacement PR. It did
not edit an address or delete a row. It did not import to a database.
