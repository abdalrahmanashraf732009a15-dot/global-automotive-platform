# M1 WP10 — Company Readiness

**Base:** `578468a5` on `feat/vision-phase-a`, which carries WP2's merge, WP8's (`c55ecc51`) and WP9's
(`578468a5`). The branch was rebased onto it. `company-licensing.md` is WP9's and stays exactly as
phase-a has it; WP10's own content lives in `docs/architecture/company-rights-status.md`, per Order 017.
**Branch:** `feat/m1-wp10-company-readiness`. No merge, no `main`, no tag.
**Orders:** 011 §WP10, amended by 013 §C and 015 §0.3 / §قرار 4–6.

## What was built

| file                                         |     lines | what it does                                                                                                             |
| -------------------------------------------- | --------: | ------------------------------------------------------------------------------------------------------------------------ |
| `scripts/company/company-registry.ts`        |       362 | The ten companies, three rights and the outreach state of each, with the evidence behind every decided right.            |
| `scripts/company/outreach-tracker.ts`        |       252 | What was said to whom and when the next word is due. Pure functions, and it refuses a touch that has not happened.       |
| `scripts/company/company-registry.test.ts`   |       219 | 18 tests: the ten brands, the rights states, the outreach state, the contact log, and the two evidence rules.            |
| `scripts/company/outreach-tracker.test.ts`   |       258 | 11 tests: empty by default; future-dated, duplicated, addressee-less and out-of-registry touches refused.                |
| `scripts/company/tsconfig.json`              |        15 | Strict TypeScript for the directory, wired into `pnpm typecheck` the way `scripts/ingestion` is.                         |
| `docs/architecture/company-rights-status.md` |        78 | The five states, why `allowed` is one of them, the Mercedes-Benz case in the registry's words, and the matrix.           |
| `docs/legal/nominative-use.md`               |        53 | What nominative use covers, what the site does and never does with a marque's name and mark, and where the policy stops. |
| `docs/reports/RIGHTS_EVIDENCE.md`            |        51 | One section per decided company with the record each decision rests on — for Mercedes-Benz, the email.                   |
| `docs/reports/contact-log.json`              |        35 | What went out on 2026-12-08 and what came back: the 37 requests, the recipients, and the one reply.                      |
| `docs/reports/m1-wp10-company-readiness.md`  | this file | The matrix, the evidence, the findings, the readiness checklist and the outreach plan.                                   |

Five files outside those change with it, and one data file:

- `package.json` adds `test:company`, extends `typecheck` to the new tsconfig, and extends `test` to
  run it — all three, the way `scripts/ingestion` is wired.
- `.github/workflows/ci.yml` gains one step in the `quality` job that runs the company tests.
- `apps/web/src/components/brand-marks.ts` gives all thirteen marks a `usage_type` of
  `nominative_reference` (Order 013 §C.5 F2).
- `data/vehicles/mercedes-benz/c-class.json` records `terms_of_use.position` as
  `not-applicable-descriptive-data`, with `data/export/*` regenerated from it (Order 013 §C.5 F1).
- `docs/architecture/data-dictionary.md` (WP9's file) had no pointer to the licensing documents; Order
  017 §6 asks for one, and it now points at `company-licensing.md` for the four classes and at
  `company-rights-status.md` for the states. `decisions.md` D8 and `3d-pipeline.md` already pointed at
  `company-licensing.md`, so they were left alone.

`axe.mjs`, `bundle-budget.json` and the three red jobs are not touched.

## What went out, and what came back

This is the part the earlier revisions of this report got wrong. It said nothing had been sent. In
fact, on **2026-12-08** permission requests went to all ten companies — 37 messages in total, two to
Toyota (press and licensing) and one to GM for Chevrolet/Cadillac — and on **2026-12-09 at 08:26
UTC** Mercedes-Benz answered with a refusal.

- `docs/reports/contact-log.json` is the record: the batch, the recipients, and the one reply with its
  sender, role, organisation, date, subject and reason.
- `docs/reports/RIGHTS_EVIDENCE.md` is what that reply decides, with the sentence it rests on.
- The registry carries the state on each company: `outreach_status`, `outreach_date`, and
  `response_date` where there is one.

Provenance, stated plainly: this branch has no mailbox, no send log and no message-id. Everything in
those two files about the outreach comes from **Order 015 §0.3 and §قرار 4–6 (manager, 14 Dec 2026)**,
and both files say so at the top. The reply's full body was not in hand and is not reproduced; the
quote in `RIGHTS_EVIDENCE.md` carries the order's own `...` elision rather than an invented sentence.
If the original message is ever attached, those files get the message-id and the body, and the quote
stops being elided.

## Status matrix — the ten

| Company       | Data    | Images   | 3D       | Outreach  | Sent       | Reply      | Mark shipped         | Notes                                |
| ------------- | ------- | -------- | -------- | --------- | ---------- | ---------- | -------------------- | ------------------------------------ |
| BMW           | pending | pending  | pending  | contacted | 2026-12-08 | —          | yes                  | Permission request sent.             |
| Mercedes-Benz | allowed | rejected | rejected | rejected  | 2026-12-08 | 2026-12-09 | yes, not drawn today | Niklas Fischer declined; data stays. |
| Audi          | pending | pending  | pending  | contacted | 2026-12-08 | —          | yes                  | Permission request sent.             |
| Toyota        | pending | pending  | pending  | contacted | 2026-12-08 | —          | yes                  | Two emails: press and licensing.     |
| Honda         | pending | pending  | pending  | contacted | 2026-12-08 | —          | no, set as text      | Permission request sent.             |
| Nissan        | pending | pending  | pending  | contacted | 2026-12-08 | —          | yes                  | Permission request sent.             |
| Hyundai       | pending | pending  | pending  | contacted | 2026-12-08 | —          | yes                  | Permission request sent.             |
| Kia           | pending | pending  | pending  | contacted | 2026-12-08 | —          | yes                  | Permission request sent.             |
| Chevrolet     | pending | pending  | pending  | contacted | 2026-12-08 | —          | no, set as text      | Sent to GM (Chevrolet/Cadillac).     |
| Lexus         | pending | pending  | pending  | contacted | 2026-12-08 | —          | yes                  | Permission request sent.             |

`allowed` is not `approved`. It means the use is permitted without a licence because there is nothing
to license: descriptive facts the manufacturer publishes. No company granted it, and it is never
evidence of a company's permission. `rejected` in the Outreach column means the company answered; the
rights columns are where the answer is written.

### The mark count, from the file

`apps/web/src/components/brand-marks.ts` holds **13** marks. **8** of the ten companies on this list
are among them: Audi, BMW, Hyundai, Kia, Lexus, Mercedes-Benz, Nissan, Toyota. Honda and Chevrolet
have no clean vector there and are set as text.

There is no `data/companies/` directory on this branch, so the count cannot come from it: Order 009
§6 sketched `data/companies/*.json` and Order 011 §WP10 dropped it in favour of the registry module.
The count above is the intersection of the file's 13 keys with the registry's ten ids, and the test
`the registry holds exactly the 10 target brands` pins the ids the intersection uses.

## The evidence behind every decided right

Every line below is quoted in the file it names, and the test checks that character for character.

| Right  | Status   | Source                                       | The source's words                                                                                                                       |
| ------ | -------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| data   | allowed  | `docs/architecture/company-rights-status.md` | `Mercedes data: allowed (descriptive data, no license applies). Owner decision 2026-12-09.`                                              |
| images | rejected | `docs/reports/RIGHTS_EVIDENCE.md`            | `Images: rejected — see email from Niklas Fischer (Contract Manager Licensing, Mercedes-Benz Customer Solutions), 2026-12-09 08:26 UTC.` |
| images | rejected | `docs/legal/nominative-use.md`               | `No manufacturer photography is shown on the site.`                                                                                      |
| 3D     | rejected | `docs/reports/RIGHTS_EVIDENCE.md`            | `3D: rejected — same email.`                                                                                                             |

The refusal rests on the email, not on the project's own policy document: `RIGHTS_EVIDENCE.md` names
the sender, his role, his organisation and the date, and carries the sentence the refusal rests on.

## Findings

**F1 — the data right is `allowed`, not `approved`.** `docs/architecture/company-licensing.md` (WP9)
records the same case and calls the data position `approved`; that file was written before Order 013
§C.5 drew the distinction, and Order 017 keeps it as WP9 wrote it. The two documents agree on the
decision and differ on one word, which `company-rights-status.md` says out loud rather than leaving a
reader to find it. The earlier revision had `data_rights:
'approved'`, resting on the order rather than on any grant, while the repository's own provenance
record said `terms_of_use: "unverified"`. Order 013 §C.5 settles it the way the evidence points: the
values are descriptive facts, no licence applies, so the right is `allowed` — a state that exists
precisely so an internal decision is never read as a company's approval. `c-class.json` now records
`not-applicable-descriptive-data`, and `data/export/*` is regenerated from it.

**F2 — the marks are recorded as nominative reference.** Order 011 §WP9 said `Logo: not used` for
Mercedes-Benz; the repository had thirteen marque marks inlined in `brand-marks.ts`, eight of them
companies on this list, with no record of the use they were drawn for and outside the reach of the
licence gate (`tools/licenses/check-licenses.mjs` scans files under `apps/web/public` and
`packages/ui`, and an SVG in a `.ts` file is neither).

Two changes close it. Every mark carries `usage_type: 'nominative_reference'`, and
`docs/legal/nominative-use.md` defines that use and its limits. The file's header, and
`nominative-use.md` itself, no longer claim `images.json` records these marks: it holds 16 records and
none of them is a brand mark.

What is still true: the marks are in the bundle, Mercedes-Benz among them, and nothing prevents the
band from drawing one. Today it does not, because `topMarques(CARS, 8)` fills the row from the
marques with the most cars and Mercedes-Benz holds six. The trademark question is now a written
policy rather than an open one, and it stays the owner's to change.

**F3 — the outreach list is ten companies; the site shows twenty-eight marques.** Gap: 10 companies
in outreach list, 28 brands in catalog. 19 brands need outreach in M2. (Chevrolet is on the outreach
list and not in the catalogue; that is why the gap is 19 and not 18.) The list stays at ten, as Order
015 says. The brands without a row: Renault (11 cars), MG, Volkswagen, Skoda, Volvo, Citroen, Chery,
Peugeot, Seat, Mazda, Opel, Jeep, Mitsubishi, EXEED, Cupra, Dacia, Fiat, Ford and Alfa Romeo.

**F4 — nine of ten are silent, and the log does not say what each of them received.** The contact log
records the kind of request sent to each company, not how the 37 messages divide between them: ten
recipients are named, two of Toyota's messages are counted, and the remaining 27 have no per-company
row. That is a gap in the record, not a gap in the sending, and it is stated in the file itself
(`counts_note`) rather than papered over. Closing it needs the sent folder: per-message recipient,
subject and message-id for all 37.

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
| Outreach: email templates ready                   | Not met           | No template exists in the repository, and the requests that went out were not sent from this branch, so their words are not here either.                                                                                       |
| Legal: ToS/Privacy drafted                        | Met, drafted only | `/terms` and `/privacy` render four sections each in both locales (`apps/web/messages/{ar,en}.json`). Neither has been reviewed by a lawyer, and neither mentions company rights.                                              |

## Outreach plan

What is done, what is owed, and what each step needs.

1. **The intro and the request — sent 2026-12-08.** All ten, 37 messages. The record is
   `contact-log.json`. Nothing in this branch sent them, and nothing here can prove delivery; that
   needs the sent folder.
2. **Follow up with the nine who have not answered.** No follow-up date is set, because no one has
   decided how long to wait. `outreach-tracker.ts` is the tool for it: `scheduleFollowUp` takes a date
   and a reason, and `outreachState` reports `follow_up_due` and `follow_up_overdue` from then on. The
   tracker is empty today, and the batch is recorded in `contact-log.json` instead, because a touch
   row per message needs the per-message record that F4 says is missing.
3. **Schedule the demo.** Needs the readiness list above: a company page, the company screen in
   admin, and the catalogue's verified rows.
4. **Ask for the three rights.** Already asked once, in the same message. One request per right from
   here on, because the answer can differ per right — Mercedes-Benz is the proof.
5. **If approved, add the company's assets; if refused, keep the data and drop the assets.**
   `refusedRights()` returns exactly the pairs that may not ship.

## What this WP did not do

- Send or receive anything. The outreach happened outside this branch; the branch records it.
- Take the marque marks out of the bundle, or decide the trademark question beyond recording the
  policy in `docs/legal/nominative-use.md`.
- Add a company page, an admin screen, or an email template.
- Verify the Mercedes-Benz refusal against the message itself. The branch has the sender, the role,
  the organisation, the date and the decision sentence as the order states them, and no message-id.
- Set a follow-up date for the nine silent companies.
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
(29 tests: 18 in `company-registry.test.ts`, 11 in `outreach-tracker.test.ts`) all pass.
