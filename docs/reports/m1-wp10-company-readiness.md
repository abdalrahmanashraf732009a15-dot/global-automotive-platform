# M1 WP10 — Company Readiness

**Base:** `1fc76717` on `feat/vision-phase-a` (WP2's merge).
**Branch:** `feat/m1-wp10-company-readiness`. No merge, no `main`, no tag, no force push.
**Order:** 011 §WP10, with §WP9's `company-licensing.md` as the rights policy it applies.

## What was built

| file                                        |     lines | what it does                                                                                                                            |
| ------------------------------------------- | --------: | --------------------------------------------------------------------------------------------------------------------------------------- |
| `scripts/company/company-registry.ts`       |       328 | The ten companies, three rights each, and the evidence table behind every right that is not `pending`.                                  |
| `scripts/company/outreach-tracker.ts`       |       252 | What was said to whom and when the next word is due. Pure functions, empty at the start, refuses a touch that has not happened.         |
| `scripts/company/company-registry.test.ts`  |       122 | Ten rows, unique slugs, every right in the four states, and the two rules: no approval without evidence, no evidence outliving its row. |
| `scripts/company/outreach-tracker.test.ts`  |       258 | 24 tests: empty by default, future-dated, duplicated, addressee-less and out-of-registry touches refused.                               |
| `scripts/company/tsconfig.json`             |        15 | Strict TypeScript for the directory, wired into `pnpm typecheck` the way `scripts/ingestion` is.                                        |
| `docs/reports/m1-wp10-company-readiness.md` | this file | The matrix, the evidence, the findings, the readiness checklist and the outreach plan.                                                  |

Two files outside the directory change with it: `package.json` gains `test:company` and extends
`typecheck` to the new tsconfig, and `.github/workflows/ci.yml` gains one step in the `quality` job
that runs the company tests. Both follow what WP2 did for `scripts/ingestion`; nothing else in
either file is touched, and `axe.mjs`, `bundle-budget.json` and the three red jobs are not touched.

## The rule this work is built on

A right is `approved` only with a record. `RIGHTS_EVIDENCE` holds one line per source with the
source's own words, and two functions enforce both halves of the rule:

- `undecidedWithoutEvidence()` lists every right that is not `pending` and has nothing to cite.
- `evidenceOutOfStep()` lists every evidence line that cites a status its company row no longer
  carries, because a quote left behind after a change reads as support for the new status.

The test asserts both lists are empty, and `assertRegistryIsHonest()` throws on either. A future
edit that types `approved` with nothing behind it fails the build rather than reaching a company.

## Status matrix — the ten

`approved` / `rejected` / `removed` appear once each, on one company. The other nine are `pending`
on all three rights because nobody has been contacted: the site has not been presented to anyone,
and a status is a fact about a conversation that happened.

| Company       | Data     | Images   | 3D       | Mark shipped in the site | Approval date | Notes                                   |
| ------------- | -------- | -------- | -------- | ------------------------ | ------------- | --------------------------------------- |
| BMW           | pending  | pending  | pending  | yes                      | —             | No outreach recorded yet.               |
| Mercedes-Benz | approved | rejected | rejected | yes, not drawn today     | 2026-12-09    | Refused image and 3D rights; data kept. |
| Audi          | pending  | pending  | pending  | yes                      | —             | No outreach recorded yet.               |
| Toyota        | pending  | pending  | pending  | yes                      | —             | No outreach recorded yet.               |
| Honda         | pending  | pending  | pending  | no, set as text          | —             | No outreach recorded yet.               |
| Nissan        | pending  | pending  | pending  | yes                      | —             | No outreach recorded yet.               |
| Hyundai       | pending  | pending  | pending  | yes                      | —             | No outreach recorded yet.               |
| Kia           | pending  | pending  | pending  | yes                      | —             | No outreach recorded yet.               |
| Chevrolet     | pending  | pending  | pending  | no, set as text          | —             | No outreach recorded yet.               |
| Lexus         | pending  | pending  | pending  | yes                      | —             | No outreach recorded yet.               |

The "mark shipped" column is not a right. It says whether `apps/web/src/components/brand-marks.ts`
carries that marque's vector art today: thirteen marks, eight of them on this list. It is in the table
because the policy in Order 011 §WP9 says logos need explicit permission, and the site already
carries seven. Finding F2 below is the detail.

## The evidence behind every decided right

Three rights are decided, all on Mercedes-Benz. Each line is the source and its own words.

| Right  | Status   | Source                                                                             | The source's words                                                         |
| ------ | -------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| data   | approved | Order 011 §WP10 status matrix (manager, 13 Dec 2026)                               | `\| Mercedes \| approved \| rejected \| rejected \| Refused 2026-12-09 \|` |
| data   | approved | Order 011 §WP9, `company-licensing.md`, "Mercedes Case"                            | `Data: kept ... If refused: remove images/3D, keep data.`                  |
| images | rejected | Order 011 §WP9, `company-licensing.md`, "Mercedes Case"                            | `Images: not_displayed ... Refused 2026-12-09`                             |
| images | rejected | `apps/web/src/lib/vehicle-photos.ts`                                               | `the project holds no licensed car photographs`                            |
| 3D     | rejected | `docs/reports/m1-wp7-3d-report.md` (branch `feat/m1-wp7-3d-optimizer`, `6235888a`) | `after removing Mercedes-Benz (its 3D rights were refused)`                |

The 3D refusal is the one with a record in this repository rather than in the order: commit
`6235888a` rebuilds the WP7 selection on nine brands and says in its message that Order 011 §2
removed Mercedes-Benz because its 3D rights were refused. That commit is on the WP7 branch, not on
this one, so the evidence line names the branch and the commit rather than a path a reader could
open from here.

## Findings

**F1 — the data right rests on the order, not on a rights document.** The registry says
`data_rights: 'approved'`, and the only sources are the two order sections above. The repository's
own provenance record for the company points the other way:

```
data/vehicles/mercedes-benz/c-class.json
  "terms_of_use": {
    "position": "unverified",
    "note": "Not read, so nothing is claimed. /en/legal-notice.html, /en/legal/,
             /en/provider/ and /en/passengercars/brand/legal-notice.html on
             mercedes-benz.com.eg all returned not found to a text fetch."
  }
```

So the data is carried from the company's published technical data, and no one has read the
company's terms. Two honest ways to close it: keep `approved` and record the order as the decision
with this note attached (what this branch does), or set the data right to `pending` until a rights
document exists. The first is what the order says; the second is what the rule "no approval without
a record" would say if the order were not a record. The reviewer should pick one, and the registry
changes in one line either way.

**F2 — "logo not used" is true of the rendering today, not of the codebase.** Order 011 §WP9 records
`Logo: not used` for Mercedes-Benz. What the repository shows:

- `apps/web/src/components/brand-marks.ts` carries thirteen marque marks, Mercedes-Benz among them,
  twelve of the thirteen drawn from Wikimedia Commons
  (`File:Mercedes-Benz Star 2022.svg`), drawn from Wikimedia Commons and recoloured to one ink.
- The home band draws eight of them: `topMarques(CARS, 8)` at `apps/web/src/app/[locale]/page.tsx:170`
  fills the row from the marques with the most cars. Today those eight are Toyota, Kia, Renault,
  Audi, MG, Volkswagen, Skoda and Hyundai. Mercedes-Benz holds six cars and is not among them, so
  its mark is not drawn on the home page today — but nothing in the code prevents it from being
  drawn, and the mark is in the bundle either way.
- The same is true for seven more companies on the outreach list (BMW, Audi, Toyota, Nissan, Hyundai,
  Kia, Lexus), none of which has granted a logo right: eight of the ten companies on the list already
  ship their mark.
- The file's own header says "`docs/licenses/images.json` records each file, its page and its
  licence". It does not: `images.json` holds sixteen asset records, none of them a marque mark, and
  `grep -c commons.wikimedia.org docs/licenses/images.json` returns 0.
- The licence gate cannot see them: `tools/licenses/check-licenses.mjs` scans files under
  `apps/web/public` and `packages/ui`, so an SVG inlined in a `.ts` file is outside it.

None of this is a copyright problem — each mark came from Commons under a recorded free licence —
and a marque's name and mark used to refer to its own cars is the nominative use Order 011 §WP9
names as the strategy. It is a trademark question, and the policy says logos need permission. The
fix is one of: take the marks out of the bundle until a company grants the logo right, or record the
decision that nominative use is the policy and say so in `images.json` so the claim in the header
becomes true. This branch does neither: it reports, because removing twelve marks is a design change
and a site-wide one, and the owner has not been asked.

**F3 — the outreach list is ten companies; the site shows twenty-eight marques.**
`apps/web/src/data/cars-pass.json` carries 152 cars across 28 marques. The ten in this registry are
the order's list. Renault (11 cars), MG, Volkswagen, Skoda, Volvo, Citroen, Chery, Peugeot, Seat,
Mazda, Opel, Jeep, Mitsubishi, EXEED, Cupra, Dacia, Fiat, Ford and Alfa Romeo appear on the site and
have no row here, so the site can be shown to a company whose own marque the matrix does not cover.
Either the registry grows to every marque the catalogue shows, or the site is shown only to the ten.
The order says ten; this is the gap it leaves.

**F4 — nothing has been sent, and the tracker says so.** `EMPTY_TRACKER` has no touches and no
follow-ups, and no file in this branch holds an outreach record. The registry cannot show `contacted`
anywhere, and `summarise(EMPTY_TRACKER, today)` returns ten `not_contacted`. That is the state of the
world, not a placeholder: `recordTouch` refuses a date in the future, an unknown company, a touch
with no addressee and the same touch twice, so the first real contact is the first row the tracker
will ever hold.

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
   Mercedes-Benz is the proof. The registry's three fields are what the answer is written into.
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
- Decide the trademark question in F2, or change `brand-marks.ts`.
- Add a company page, an admin screen, or an email template.
- Verify any company's rights with the company itself. The only rights record in existence is the
  order's matrix, and F1 says what that is worth.
- Add `data/companies/*.json` or `scripts/company/license-agreements.ts`, which Order 009 §6 sketched.
  Order 011 §WP10's file list drops both, and one source of truth for a status beats two that can
  drift.

## The five required checks

On `1f11c7f7`, the head of this branch, all five are green:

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
  starts from, so it is not a WP10 regression. `bundle-budget.json` is on the do-not-touch list for
  this work order and is not touched here.
- **`axe` / Lighthouse** and **`admin-e2e`** are the other two known-red jobs and are untouched.

Locally, before the push: `pnpm lint`, `pnpm format:check`, `pnpm typecheck` and `pnpm test:company`
(24 tests) all pass.
