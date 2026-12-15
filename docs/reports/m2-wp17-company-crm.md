# M2 WP17 — company outreach CRM

Order 042. Branch `feat/m2-wp17-company-crm`, off `feat/vision-phase-a`.

What this work package turns into rows: the ten companies the platform asks for rights, the three
rights each one has or has not granted, and every message that went to them or came back. Before
this, all of it lived in `scripts/company/company-registry.ts` and `docs/reports/contact-log.json` -
a source file and a report - so the admin console could not show a company, filter by a right, or
put a date against a company.

## Files

| File                                         | Lines | What it is                                                                                                          |
| -------------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------- |
| `packages/db/migrations/0015_outreach.sql`   | 220   | `companies` and `company_outreach`, with the shape checks that keep a plan from reading as a message.               |
| `packages/db/seed/companies.json`            | 200   | The ten companies and the twelve touches, generated from the registry and the contact log.                          |
| `packages/db/src/seed.ts`                    | +130  | `seedCompanies`: reconciles the companies and writes each touch once. No follow-up is seeded.                       |
| `packages/db/src/test-seed.ts`               | +55   | Eight checks: ten companies, all connected, twelve touches, no invented follow-up, Mercedes-Benz's three decisions. |
| `packages/db/tests/constraint_tests.sql`     | +120  | 19 constraint cases for the two tables (142 rows now, up from 123).                                                 |
| `scripts/company/email-templates.ts`         | 300   | `intro`, `followup`, `demo` in English and Arabic. No transport, and the sender is a required parameter.            |
| `scripts/company/demo-scheduler.ts`          | 200   | Which half-hour a demo can take: three slots a day, Sunday to Thursday, one demo at a time.                         |
| `scripts/company/outreach-tracker.ts`        | +30   | A touch now carries a direction, and `touchHistory` reads one company's conversation oldest first.                  |
| `scripts/company/seed-data.test.ts`          | 110   | Fails when the seed and the registry disagree, or when a touch is not in the contact log.                           |
| `apps/api/src/admin/companies.controller.ts` | 130   | Five admin routes: list, detail, record a touch, set a follow-up, the due queue.                                    |
| `apps/api/src/admin/companies.service.ts`    | 300   | The queries, the state rule, and the refusals the database would otherwise have to give as a 500.                   |
| `apps/api/test/companies.spec.ts`            | 215   | Nine tests over the seeded rows, the filters, the states, the duplicate and future refusals, the queue order.       |

## The two tables

`companies` is one row per company, keyed by the catalogue slug (`mercedes-benz`, not `mercedes`), so
a row joins to the data it is about. The three rights are three columns because they are granted
apart: Mercedes-Benz refused its images and its 3D models on 2026-12-09 and its descriptive data
stayed `allowed`. `allowed` is not `approved` - descriptive facts carry no licence to grant.

`company_outreach` holds one row per touch (a message that went, `outbound`, or one that came back,
`inbound`) and one row per follow-up. A touch carries the day it happened, the channel and the
addressee; a follow-up carries the day it is due and a reason, and the shape check refuses a channel,
a direction or an addressee on it. Two rules do the work of a comment:

- `company_outreach_touch_not_after_recording` refuses a touch dated after the day it was recorded.
  A planned message is not a message.
- `ux_company_outreach_open_follow_up` allows one follow-up per company. Scheduling again replaces
  the date instead of leaving a reader to guess which of two is live.

## The number

The register in `docs/migrations-numbering.md` reserves **0015 for WP17 outreach**, and 0015 was free:
the files on this base are 0013, 0014, 0018 and 0019. Order 042 names `0020_outreach.sql`; the order
also says to take the next free number when the numbering is in use, and the register is the index
that makes a number mean the same thing in every report ever written. Taking 0020 would leave 0015
reserved for this very work package, which is the one outcome the register exists to prevent.

## The state a company is in

`not_contacted` (no touch), `contacted`, `follow_up_due` (the follow-up is dated today) and
`follow_up_overdue` (its day has passed). It is computed from the rows against a day the caller
names: the API takes `?on=YYYY-MM-DD`, and with no parameter it uses today in Africa/Cairo, computed
with `Intl` so no DST arithmetic is hand-written. It is the same rule
`scripts/company/outreach-tracker.ts` applies to the same rows, and the API test stands on a named
day so the result does not depend on when it runs.

## The three emails

`intro` asks for the three rights and says each is a separate decision. `followup` names the day the
first request went and says silence is not agreement. `demo` proposes a slot. Each exists in English
and Arabic; the company's name stays in English inside the Arabic body, the rule the site's Arabic UI
follows for marque names.

Two things are structural rather than promised:

- **The sender is a parameter with no default.** There is no address in the file, and a render with no
  sender throws instead of printing `{{sender_email}}`. The project has no mail setup and no
  recorded public contact address, so inventing one was not an option.
- **Nothing claims a permission.** The intro says the images and the models "will not be until we hold
  your written permission", and a test refuses a body that reads as an approval.

No template sends anything: there is no transport in this repository, and order 042 forbids a real
email to a real company.

## The demo scheduler

Three slots a day (10:00, 11:30, 14:00), Sunday to Thursday, in Africa/Cairo - the project's own
calendar, because the walkthrough is the project's own time. It refuses a past date, a Friday or a
Saturday, a time that is not one of the three, a company that already has a demo booked, and a slot
another company already holds. It returns the slot; nothing books it and nothing invites anyone.

**Known limit:** the times are Cairo wall clock. A company in Munich reads 10:00 and means 09:00 its
own time, so the invitation has to say the timezone. Converting per company needs each company's
timezone on record, which the registry does not carry.

## What is in the database, and what is not

Ten companies and twelve touches: the eleven messages `docs/reports/contact-log.json` records for
2026-12-08 and the one reply, Niklas Fischer's refusal of 2026-12-09. Every company has at least one
touch, so the outreach record reaches all ten.

No follow-up is seeded. The WP10 report says no one has decided how long to wait for the nine that
never answered, and a seeded date would be a decision the project has not made. The queue is empty
because it is empty.

## Checks

Local, before the push: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test:company`
(60 tests), `pnpm test:db` (142/142), `pnpm db:rollback:test` (up, down, up: identical fingerprint,
72 tables), `pnpm --filter @gap/db test:seed`, `test:mutations`, `test:license-approval`,
`test:image-registry`, `validate:image-registry`, `validate:licenses --database`,
`test:backup-restore`, and the API suite (25 suites, 237 tests, coverage gate 80% - 96.4% statements,
85.9% branches). `pnpm db:types` regenerates `packages/db/src/generated/db-types.ts` with no further
change.

## What this WP did not do

- Send, draft-send or schedule a real email to any company. The templates render and stop.
- Set a follow-up date for any company.
- Build an admin screen. The five routes are the API an admin page will call; the console's company
  screen is its own work package.
- Change the registry, the contact log, the catalogue, `bundle-budget.json`, `axe.mjs` or `ci.yml`.
- Regenerate `docs/architecture/data-dictionary.md`, which still describes the 0010-era 65 tables.
