# M1 WP10 — Company Readiness

**Base:** `1fc76717` on `feat/vision-phase-a` (WP2's merge).
**Branch:** `feat/m1-wp10-company-readiness`. No merge, no `main`, no tag, no force push.
**Order:** 011 §WP10, as amended by Order 013 §C (the fix round this revision answers).

## What was built

| file                                        |     lines | what it does                                                                                                                                 |
| ------------------------------------------- | --------: | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `scripts/company/company-registry.ts`       |       326 | The ten companies, three rights each, and the evidence table behind every right that is not `pending`.                                       |
| `scripts/company/outreach-tracker.ts`       |       252 | What was said to whom and when the next word is due. Pure functions, empty at the start, refuses a touch that has not happened.              |
| `scripts/company/company-registry.test.ts`  |       167 | 16 tests: the ten rows, the four-plus-one states, and the two rules — no decided right without evidence, no quote that is not in its source. |
| `scripts/company/outreach-tracker.test.ts`  |       258 | 11 tests: empty by default; future-dated, duplicated, addressee-less and out-of-registry touches refused.                                    |
| `scripts/company/tsconfig.json`             |        15 | Strict TypeScript for the directory, wired into `pnpm typecheck` the way `scripts/ingestion` is.                                             |
| `docs/architecture/company-licensing.md`    |        79 | The rights record in words: the strategy, the five states, the Mercedes-Benz case, and the order lines behind it.                            |
| `docs/legal/nominative-use.md`              |        51 | What nominative use covers, what the site does and never does with a marque's name and mark, and where the policy stops.                     |
| `docs/reports/m1-wp10-company-readiness.md` | this file | The matrix, the evidence, the findings, the readiness checklist and the outreach plan.                                                       |

Three files outside those change with it, and one data file:

- `package.json` adds `test:company`, extends `typecheck` to the new tsconfig, and extends `test` to
  run it — all three, the way `scripts/ingestion` is wired.
- `.github/workflows/ci.yml` gains one step in the `quality` job that runs the company tests.
- `apps/web/src/components/brand-marks.ts` gives all thirteen marks a `usage_type` of
  `nominative_reference` (Order 013 §C.5 F2).
- `data/vehicles/mercedes-benz/c-class.json` records `terms_of_use.position` as
  `not-applicable-descriptive-data`, with `data/export/*` regenerated from it (Order 013 §C.5 F1).

`axe.mjs`, `bundle-budget.json` and the three red jobs are not touched.

## The rule this work is built on

A right is decided only with a record, and the record is checked, not trusted:

- `undecidedWithoutEvidence()` lists every right that is not `pending` and has nothing to cite.
- `evidenceOutOfStep()` lists every evidence line that cites a status its company row no longer
  carries, because a quote left behind after a change reads as support for the new status.
- Every evidence line names a path in this repository, and the test reads that file and asserts the
  quote is in it **character for character**. A drifted quote fails the build. An order number, a
  branch that is not this one, or a paraphrase is not an acceptable source.

`assertRegistryIsHonest()` throws on the first two. The third is its own test.

## Status matrix — the ten

`rejected` appears twice, `allowed` once, all on one company. The other nine are `pending` on all
three rights because nobody has been contacted: the site has not been presented to anyone, and a
status is a fact about a conversation that happened.

| Company       | Data    | Images   | 3D       | Mark shipped in the site | Decision date | Notes                                   |
| ------------- | ------- | -------- | -------- | ------------------------ | ------------- | --------------------------------------- |
| BMW           | pending | pending  | pending  | yes                      | —             | No outreach recorded yet.               |
| Mercedes-Benz | allowed | rejected | rejected | yes, not drawn today     | 2026-12-09    | Refused image and 3D rights; data kept. |
| Audi          | pending | pending  | pending  | yes                      | —             | No outreach recorded yet.               |
| Toyota        | pending | pending  | pending  | yes                      | —             | No outreach recorded yet.               |
| Honda         | pending | pending  | pending  | no, set as text          | —             | No outreach recorded yet.               |
| Nissan        | pending | pending  | pending  | yes                      | —             | No outreach recorded yet.               |
| Hyundai       | pending | pending  | pending  | yes                      | —             | No outreach recorded yet.               |
| Kia           | pending | pending  | pending  | yes                      | —             | No outreach recorded yet.               |
| Chevrolet     | pending | pending  | pending  | no, set as text          | —             | No outreach recorded yet.               |
| Lexus         | pending | pending  | pending  | yes                      | —             | No outreach recorded yet.               |

`allowed` is not `approved`. It means the use is permitted without a licence because there is nothing
to license: descriptive facts the manufacturer publishes. No company granted it, and it is never
evidence of a company's permission.

### The mark count, from the file

`apps/web/src/components/brand-marks.ts` holds **13** marks. **8** of the ten companies on this list
are among them: Audi, BMW, Hyundai, Kia, Lexus, Mercedes-Benz, Nissan, Toyota. Honda and Chevrolet
have no clean vector there and are set as text.

There is no `data/companies/` directory on this branch, so the count cannot come from it: Order 009
§6 sketched `data/companies/*.json` and Order 011 §WP10 dropped it in favour of the registry module.
The count above is the intersection of the file's 13 keys with the registry's ten ids, and the test
`the registry holds the ten companies, once each` pins the ids the intersection uses. The earlier
revision of this report said "twelve marks, seven of them on this list": twelve was the number of
marks with a Commons `source` line, seven was a miscount, and both were wrong.

## The evidence behind every decided right

Every line below is quoted in the file it names, and the test checks that. The full sentences, in
context, are in `docs/architecture/company-licensing.md`.

| Right  | Status   | Source                                   | The source's words                                                                          |
| ------ | -------- | ---------------------------------------- | ------------------------------------------------------------------------------------------- |
| data   | allowed  | `docs/architecture/company-licensing.md` | `Mercedes data: allowed (descriptive data, no license applies). Owner decision 2026-12-09.` |
| images | rejected | `docs/architecture/company-licensing.md` | `Mercedes-Benz images: rejected on 2026-12-09`                                              |
| images | rejected | `docs/legal/nominative-use.md`           | `No manufacturer photography is shown on the site.`                                         |
| 3D     | rejected | `docs/architecture/company-licensing.md` | `after removing Mercedes-Benz (its 3D rights were refused)`                                 |

The 3D sentence is itself a quotation: it is from `docs/reports/m1-wp7-3d-report.md` on branch
`feat/m1-wp7-3d-optimizer`, commit `6235888a`, where the WP7 selection was rebuilt on the nine brands
the database carries. That branch is not merged here, so the sentence is reproduced in
`company-licensing.md` with its provenance rather than cited by a path a reader cannot open on this
branch.

## Findings

**F1 — resolved by Order 013: the data right is `allowed`, not `approved`.** The earlier revision had
`data_rights: 'approved'`, resting on the order rather than on any grant, while the repository's own
provenance record said the opposite:

```
data/vehicles/mercedes-benz/c-class.json (before this change)
  "position": "unverified",
  "note": "Not read, so nothing is claimed. ..."
```

Order 013 §C.5 settles it the way the evidence points: the values are descriptive facts, no licence
applies, so the right is `allowed` — a state that exists precisely so an internal decision is never
read as a company's approval. `c-class.json` now records `not-applicable-descriptive-data`, and
`data/export/*` is regenerated from it. The distinction is written out in
`docs/architecture/company-licensing.md`, because the next person to add a company will reach for
`approved` first.

**F2 — resolved by Order 013: the marks are recorded as nominative reference.** Order 011 §WP9 said
`Logo: not used` for Mercedes-Benz; what the repository showed was thirteen marque marks inlined in
`brand-marks.ts`, eight of them companies on this list, with no record of the use they were drawn for
and outside the reach of the licence gate (`tools/licenses/check-licenses.mjs` scans files under
`apps/web/public` and `packages/ui`, and an SVG in a `.ts` file is neither).

Two changes close it. Every mark now carries `usage_type: 'nominative_reference'`, and
`docs/legal/nominative-use.md` defines that use and its limits: names and marks refer to the marque's
own products, never to a partnership, sponsorship or endorsement; no logo in marketing material
without written permission; no altered or combined marks; a mark comes out when the company asks.
The file's header no longer claims `images.json` records these marks, because it does not.

What is still true: the marks are in the bundle, Mercedes-Benz among them, and nothing prevents the
band from drawing one. Today it does not, because `topMarques(CARS, 8)` fills the row from the
marques with the most cars and Mercedes-Benz holds six. The trademark question is now a written
policy rather than an open one, and it stays the owner's to change.

**F3 — the outreach list is ten companies; the site shows twenty-eight marques.** Gap: 10 companies
in outreach list, 28 brands in catalog. 18 brands need outreach in M2. The list stays at ten, as
Order 013 §C.5 F3 says. The eighteen without a row: Renault (11 cars), MG, Volkswagen, Skoda, Volvo,
Citroen, Chery, Peugeot, Seat, Mazda, Opel, Jeep, Mitsubishi, EXEED, Cupra, Dacia, Fiat, Ford and
Alfa Romeo.

**F4 — nothing has been sent, and the tracker says so.** `EMPTY_TRACKER` has no touches and no
follow-ups, and no file in this branch holds an outreach record. `summarise(EMPTY_TRACKER, today)`
returns ten `not_contacted`. That is the state of the world, not a placeholder: `recordTouch` refuses
a date in the future, an unknown company, a touch with no addressee and the same touch twice.

## Site readiness checklist

The order's eight items, against what this branch can check. "Not met" is not a failure of WP10: it
says what a company would still find missing if the demo happened today.

| Item                                              | State             | What this branch can show                                                                                                                                                                                                      |
| ------------------------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Catalog: 10 manufacturers, 50 models, 200 configs | Partly            | WP2 ingested 10 manufacturers, 10 brands and 326 models, every one at `status = 'draft'`; `verification_status = 'verified'` rows anywhere: 0. The seed still has 5 configurations. The 50/200 target is WP6's and is not met. |
| Search: Arabic search working                     | Met               | WP4's engine and `0011_search_functions.sql` are on this base; `docs/reports/m1-wp4-search-report.md` records the 20 queries and their timings.                                                                                |
| Images: all not displayed                         | Met               | `vehicle_images.status` defaults to `draft` (`0001_baseline_v1.3.1.sql:352`); WP3 found 24 draft assets and no image links. The site shows the owner's own renders, never manufacturer photography.                            |
| 3D: 10 models selected + optimized                | Partly            | 9 brands after Mercedes-Benz was removed, 4 of 9 accepted, 5 need M2 (WP7 report). The optimizer's own job is green on the four studio vehicles.                                                                               |
| Company pages: available for each                 | Not met           | There is no `/companies` route. `apps/web/src/app/[locale]/` holds cars, dealers, workshops, markets, studio, admin, terms and privacy; no company page exists to show.                                                        |
| Admin: can manage companies                       | Not met           | The admin console exists (`/admin`, `/admin/moderation`, `/admin/parts`, `/admin/users`) and has no company screen; the registry is a source file, not a table.                                                                |
| Outreach: email templates ready                   | Not met           | No template exists in the repository. Writing one before the addressee and the sender identity are decided would be a draft with nowhere to go.                                                                                |
| Legal: ToS/Privacy drafted                        | Met, drafted only | `/terms` and `/privacy` render four sections each in both locales (`apps/web/messages/{ar,en}.json`). Neither has been reviewed by a lawyer, and neither mentions company rights.                                              |

## Outreach plan

The order's five steps, with what each one needs before it can start.

1. **Send the intro to each company.** Needs three things first: the address to write to (see below),
   the sender identity the message goes out under, and the owner's approval of the words. The
   `website` column is the brand's own site, not an address: fetched on 2026-12-14, `bmw.com`
   resolved to BMW Nederland, `hyundai.com` and `kia.com` to their US sites, and `lexus.com` returned
   no readable text to a plain fetch. So the column is a starting point, and the press or licensing
   office of each company is still to be found.
2. **Schedule the demo.** Needs the readiness list above: a company page, the company screen in
   admin, and the catalogue's verified rows.
3. **Ask for the three rights.** One request per right, because the answer can differ per right —
   Mercedes-Benz is the proof. The registry's three fields are what the answer is written into, and
   `allowed` is not one of the answers a company gives.
4. **If approved, add the company's assets.** The rights are what unlock the mark, the photography
   and the 3D model. `refusedRights()` returns exactly the pairs that may not ship.
5. **If refused, remove the company.** `removed` is a fourth state for a right that was granted and
   later withdrawn; a refused right is `rejected`, and the data stays unless the company refuses that
   too.

Every step records what happened in `outreach-tracker.ts`: a touch when a message goes out, a
follow-up with a date and a reason when a reply is owed. Nothing in the plan is written down as done
before it is.

## What this WP did not do

- Contact anyone. No email, no form, no call, and no address was collected.
- Take the marque marks out of the bundle, or decide the trademark question beyond recording the
  policy in `docs/legal/nominative-use.md`.
- Add a company page, an admin screen, or an email template.
- Verify any company's rights with the company itself. The only rights record is the one this branch
  writes down, and F1 says what it is worth.
- Add `data/companies/*.json` or `scripts/company/license-agreements.ts`, which Order 009 §6 sketched.
  Order 011 §WP10's file list drops both, and one source of truth for a status beats two that can
  drift.

## The five required checks

On the head of this branch, all five are green:

| Check                                                                | Result    |
| -------------------------------------------------------------------- | --------- |
| `quality` — lint, format, types                                      | **green** |
| `dataset` — invariants, quality gate, row counts, dedupe             | **green** |
| `database` — migrations, 87 constraint tests, rollback, seed         | **green** |
| `api` — tests with the 80% coverage gate                             | **green** |
| `compose` — postgres 16 + redis healthy, connection test, migrations | **green** |

The three jobs outside the five are the three that are already red on this repository, and this
branch does not touch them:

- **`web-build`** fails on the bundle-budget gate: `bundle budget: 14 breach(es)`, `/[locale] 122 kB`
  against a `114 kB` limit, and thirteen routes with no baseline in `apps/web/bundle-budget.json`.
  The same fourteen breaches and the same `122 kB` appear on `1fc76717`, the commit this branch
  starts from, so it is not a WP10 regression.
- **`axe` / Lighthouse** and **`admin-e2e`** are the other two known-red jobs and are untouched.

Locally, before the push: `pnpm lint`, `pnpm format:check`, `pnpm typecheck` and `pnpm test:company`
(27 tests: 16 in `company-registry.test.ts`, 11 in `outreach-tracker.test.ts`) all pass.
