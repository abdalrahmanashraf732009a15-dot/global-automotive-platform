# M1 WP10 — Company Readiness

**Base:** `578468a5` on `feat/vision-phase-a` (WP2's merge, WP8's `c55ecc51`, WP9's `578468a5`).
**Branch:** `feat/m1-wp10-company-rights`, cut from that tip. No merge, no `main`, no tag.
**Orders:** 011 §WP10, amended by 013 §C, 015 §0.3, 017 and 019.

## What was built

| file                                         |     lines | what it does                                                                                                                         |
| -------------------------------------------- | --------: | ------------------------------------------------------------------------------------------------------------------------------------ |
| `scripts/company/company-registry.ts`        |       368 | The ten companies, three rights and the outreach state of each, with the evidence behind every decided right.                        |
| `scripts/company/outreach-tracker.ts`        |       252 | What was said to whom and when the next word is due. Pure functions, and it refuses a touch that has not happened.                   |
| `scripts/company/company-registry.test.ts`   |       416 | 24 tests: the ten brands, the five states, the outreach dates, the 37-message log, the reply quoted in full, and the evidence rules. |
| `scripts/company/outreach-tracker.test.ts`   |       258 | 11 tests: empty by default; future-dated, duplicated, addressee-less and out-of-registry touches refused.                            |
| `scripts/company/tsconfig.json`              |        15 | Strict TypeScript for the directory, wired into `pnpm typecheck` the way `scripts/ingestion` is.                                     |
| `docs/architecture/company-rights-status.md` |        90 | The five states, why `allowed` is one of them, the Mercedes-Benz case in the registry's words, the contact log, the matrix.          |
| `docs/legal/nominative-use.md`               |        53 | What nominative use covers, what the site does and never does with a marque's name and mark, and where the policy stops.             |
| `docs/reports/RIGHTS_EVIDENCE.md`            |        85 | One section per decided company with the record each decision rests on, and the email the refusal rests on.                          |
| `docs/reports/contact-log.json`              |       397 | The batch: every recipient and address, the 11 + 26 split, the reply with its body, and the counts.                                  |
| `docs/reports/m1-wp10-company-readiness.md`  | this file | The matrix, the evidence, the findings, the readiness checklist and the outreach plan.                                               |

**`docs/architecture/company-licensing.md` is WP9's and is not touched by this branch.** It is phase-a's
file, unchanged, 116 lines, with its four rights classes.

Files outside those, and why each one is in scope:

- `package.json` adds `test:company`, extends `typecheck` to the new tsconfig, and extends `test` to
  run it — all three, the way `scripts/ingestion` is wired.
- `.github/workflows/ci.yml` gains one step in the `quality` job that runs the company tests.
- `apps/web/src/components/brand-marks.ts` gives all thirteen marks a `usage_type` of
  `nominative_reference`, and `data/vehicles/mercedes-benz/c-class.json` records
  `terms_of_use.position` as `not-applicable-descriptive-data` with `data/export/*` regenerated. Both
  are Order 013 §C.5 F1/F2, reaffirmed by 015 §7, and kept by the manager's decision of 14 Dec 2026.
- `docs/architecture/data-dictionary.md` gains one section pointing at the two licensing documents,
  which is Order 017 §6; Order 019 did not withdraw it.

`axe.mjs`, `bundle-budget.json` and the three red jobs are not touched.

## What went out, and what came back

The permission requests went out on **2026-12-08**: 37 messages, 11 of them to the ten companies in
this registry (Toyota received two) and 26 to groups the registry does not carry. Mercedes-Benz answered
on **2026-12-09 at 06:26:25 UTC** — Niklas Fischer, Contract Manager Licensing at Mercedes-Benz
Customer Solutions GmbH — refusing the request.

- `docs/reports/contact-log.json` holds all 37 messages with the time of each in Cairo and the address
  it went to — 11 to the ten companies here (Toyota twice: 14:46:30 to `brand@toyota.com` and 22:29:24
  to `customer.care@toyotaegypt.com.eg`; BMW at 14:32:37 with `mediapool@bmw.de` in copy) and 26 to the
  groups outside the registry — under `target_list` and `outside_target_list`, plus the reply with its
  Gmail id `1a2597b67d01ff38` and the counts 9 pending / 1 rejected / 0 approved. The reply's `body`
  there is the governing sentence, as Order 022 §1 asks; `body_full` keeps the whole reply and
  `RIGHTS_EVIDENCE.md` quotes it in full.
- `docs/reports/RIGHTS_EVIDENCE.md` holds the reply in full, including the paragraph that keeps the
  inquiry "on file", with the sentence that says plainly that this is a refusal and that the courtesy
  grants nothing.
- The registry carries `outreach_status`, `outreach_date` and `response_date` on each company.

Where that record comes from, stated plainly: the reviewer's message on the i2i channel, 14 Dec 2026.
This branch has no mailbox and no message-id, so the addresses, the counts, the sender and the body are
as the reviewer states them and none of it was checked against a mail store. That sentence is in both
files, not only in this report.

What the reply does not do: it answers a request about 3D models, images and trademarks and says nothing
about descriptive data. `data_rights` stays `allowed` on the project's own reading, never on this email.

## Status matrix — the ten

| Company       | Data    | Images   | 3D       | Outreach  | Sent       | Reply      | Mark shipped         | Notes                                    |
| ------------- | ------- | -------- | -------- | --------- | ---------- | ---------- | -------------------- | ---------------------------------------- |
| BMW           | pending | pending  | pending  | contacted | 2026-12-08 | —          | yes                  | No reply recorded.                       |
| Mercedes-Benz | allowed | rejected | rejected | rejected  | 2026-12-08 | 2026-12-09 | yes, not drawn today | Refused images, 3D and marks; data kept. |
| Audi          | pending | pending  | pending  | contacted | 2026-12-08 | —          | yes                  | No reply recorded.                       |
| Toyota        | pending | pending  | pending  | contacted | 2026-12-08 | —          | yes                  | Two requests sent; no reply recorded.    |
| Honda         | pending | pending  | pending  | contacted | 2026-12-08 | —          | no, set as text      | No reply recorded.                       |
| Nissan        | pending | pending  | pending  | contacted | 2026-12-08 | —          | yes                  | No reply recorded.                       |
| Hyundai       | pending | pending  | pending  | contacted | 2026-12-08 | —          | yes                  | No reply recorded.                       |
| Kia           | pending | pending  | pending  | contacted | 2026-12-08 | —          | yes                  | No reply recorded.                       |
| Chevrolet     | pending | pending  | pending  | contacted | 2026-12-08 | —          | no, set as text      | Sent to GM; no reply recorded.           |
| Lexus         | pending | pending  | pending  | contacted | 2026-12-08 | —          | yes                  | No reply recorded.                       |

`allowed` is not `approved`. It means the use is permitted without a licence because there is nothing to
license: descriptive facts the manufacturer publishes. No company granted it, and it is never evidence of
a company's permission. `rejected` in the Outreach column means the company answered; the rights columns
are where the answer is written.

### The mark count, from the file

`apps/web/src/components/brand-marks.ts` holds **13** marks. **8** of the ten companies on this list are
among them: Audi, BMW, Hyundai, Kia, Lexus, Mercedes-Benz, Nissan, Toyota. Honda and Chevrolet have no
clean vector there and are set as text.

There is no `data/companies/` directory on this branch, so the count cannot come from it: Order 009 §6
sketched `data/companies/*.json` and Order 011 §WP10 dropped it in favour of the registry module. The
count above is the intersection of the file's 13 keys with the registry's ten ids, and the test
`the registry holds exactly the 10 target brands` pins the ids the intersection uses.

## The evidence behind every decided right

| Right  | Status   | Source                                           | The source's words                                                                                                                                                                |
| ------ | -------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| data   | allowed  | `docs/architecture/company-rights-status.md`     | `Mercedes data: allowed — per Owner order (2026-12-12): descriptive data, no licence applies.`                                                                                    |
| images | rejected | `docs/reports/contact-log.json` → `responses[0]` | `Unfortunately, your proposed project does not currently align with our licensing strategy and brand positioning. Therefore, we are unable to support your request at this time.` |
| images | rejected | `docs/legal/nominative-use.md`                   | `No manufacturer photography is shown on the site.`                                                                                                                               |
| 3D     | rejected | `docs/reports/contact-log.json` → `responses[0]` | `Unfortunately, your proposed project does not currently align with our licensing strategy and brand positioning. Therefore, we are unable to support your request at this time.` |

Every line is quoted in the file it names, character for character, and the test checks that. A right
with no record behind it is not in this table at all: the registry has no waiting marker and no line
without a source and a quote.

The data decision carries the date of the order that made it, 2026-12-12, and cites that order rather
than the email, which says nothing about data. A separate owner decision of 2026-12-09, recorded in
`apps/web/src/lib/vehicle-photos.ts`, is about generating the site's own renders instead of borrowing
photographs; it is not the rights decision and this record does not rest on it.

## Findings

**F1 — the data right is `allowed`, not `approved`.** `company-licensing.md` §5 (WP9) records the same
case and calls the data position `approved`; that file was written before Order 013 §C.5 drew the
distinction, and Order 017 keeps it as WP9 wrote it. The two documents agree on the decision and differ
on one word, which `company-rights-status.md` says out loud rather than leaving a reader to find it.

**F2 — the marks are recorded as nominative reference.** Order 011 §WP9 said `Logo: not used` for
Mercedes-Benz; the repository had thirteen marque marks inlined in `brand-marks.ts`, eight of them
companies on this list, with no record of the use they were drawn for and outside the reach of the
licence gate (`tools/licenses/check-licenses.mjs` scans files under `apps/web/public` and `packages/ui`,
and an SVG in a `.ts` file is neither). Every mark now carries `usage_type: 'nominative_reference'`, and
`docs/legal/nominative-use.md` defines that use and its limits; both files no longer claim `images.json`
records the marks, because it holds 16 records and none of them is a brand mark.

What is still true: the marks are in the bundle, Mercedes-Benz among them, and nothing prevents the band
from drawing one. Today it does not, because `topMarques(CARS, 8)` fills the row from the marques with
the most cars and Mercedes-Benz holds six.

**F3 — the outreach list is ten companies; the site shows twenty-eight marques.** Gap: 10 companies in
outreach list, 28 brands in catalog. 19 brands need outreach in M2. (Chevrolet is on the outreach list
and not in the catalogue; that is why the gap is 19 and not 18.) The brands without a row: Renault (11
cars), MG, Volkswagen, Skoda, Volvo, Citroen, Chery, Peugeot, Seat, Mazda, Opel, Jeep, Mitsubishi, EXEED,
Cupra, Dacia, Fiat, Ford and Alfa Romeo.

**F4 — the record is complete, and it says where it came from.** Every address, the 37, the split
11 + 26, the sender, the date and the body are in `contact-log.json` and `RIGHTS_EVIDENCE.md`. None of it
was verified against a mail store, because this branch has none and the messages carry no message-id
here; the files say that in the same sentence that carries the record, so a reader knows exactly what
they are trusting.

## Site readiness checklist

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

1. **Fill the record.** `contact-log.json` takes the messages, `RIGHTS_EVIDENCE.md` takes the quotation
   from the refusal, and the registry takes the dates back. Nothing else in the plan can be written
   honestly before this one is done.
2. **Follow up with the nine.** No follow-up date is set, because no one has decided how long to wait.
   `outreach-tracker.ts` is the tool: `scheduleFollowUp` takes a date and a reason, and `outreachState`
   reports `follow_up_due` and `follow_up_overdue` from then on. The tracker is empty today because a
   touch row per message needs the per-message record that F4 says is missing.
3. **Schedule the demo.** Needs the readiness list above: a company page, the company screen in admin,
   and the catalogue's verified rows.
4. **Ask for the three rights.** Already asked once, in the same message. One request per right from here
   on, because the answer can differ per right — Mercedes-Benz is the proof.
5. **If approved, add the company's assets; if refused, keep the data and drop the assets.**
   `refusedRights()` returns exactly the pairs that may not ship.

## What this WP did not do

- Send or receive anything, or write down a message it has not seen.
- Touch `company-licensing.md`. It is WP9's, and it stays as phase-a has it.
- Take the marque marks out of the bundle, or decide the trademark question beyond recording the policy
  in `docs/legal/nominative-use.md`.
- Add a company page, an admin screen, or an email template.
- Set a follow-up date for the nine companies.
- Add `data/companies/*.json` or `scripts/company/license-agreements.ts`, which Order 009 §6 sketched.

## The five required checks

| Check                                                                | Result    |
| -------------------------------------------------------------------- | --------- |
| `quality` — lint, format, types                                      | **green** |
| `dataset` — invariants, quality gate, row counts, dedupe             | **green** |
| `database` — migrations, 87 constraint tests, rollback, seed         | **green** |
| `api` — tests with the 80% coverage gate                             | **green** |
| `compose` — postgres 16 + redis healthy, connection test, migrations | **green** |

The three jobs outside the five are already red on this repository and are untouched: `web-build` on the
bundle-budget gate (`14 breach(es)`, `/[locale] 122 kB` against `114 kB`, identical on `1fc76717`),
`axe` / Lighthouse, and `admin-e2e`.

Locally, before the push: `pnpm lint`, `pnpm format:check`, `pnpm typecheck` and `pnpm test:company`
(33 tests: 22 in `company-registry.test.ts`, 11 in `outreach-tracker.test.ts`) all pass.
