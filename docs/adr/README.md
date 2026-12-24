# Architecture decision records

Every decision this repository has written down, where it lives, and whether it is in force. Three
homes, one index: numbered ADR files in this folder, the M1 decision log, and the Stage 02 decision
list. A fourth section lists the records that exist on other branches and are not in this one yet,
so that nobody re-decides something already decided.

## How to read the status

| Status   | Meaning                                                                   |
| -------- | ------------------------------------------------------------------------- |
| ACCEPTED | In force, and something enforces it: a migration, a gate, a test          |
| PROPOSED | Written, not approved by the owner, removable in one commit               |
| DRAFT    | Not a decision yet: the owner has open questions it depends on            |
| recorded | A documented choice with no enforcement yet (the M1 log's own vocabulary) |
| deferred | Decided against for now, with the reason                                  |

The owner approves a decision. A decision that needs him is an open question, not a row in a table
that pretends otherwise.

## ADR files in this folder

| ID                                             | Decision                                                                        | Status   | Date       |
| ---------------------------------------------- | ------------------------------------------------------------------------------- | -------- | ---------- |
| [ADR-0018](ADR-0018-cc-by-sa-refused.md)       | CC-BY-SA is refused everywhere: any change to a ShareAlike work is a derivative | ACCEPTED | 2026-12-14 |
| [ADR-0021](ADR-0021-studio-noindex.md)         | The studio stays out of the index, with an explicit gate exception              | ACCEPTED | 2026-12-14 |
| [ADR-0022](ADR-0022-system-actor-bootstrap.md) | A system actor for bootstrap, temporary until real accounts exist               | ACCEPTED | 2026-12-15 |
| [ADR-S03](ADR-S03-db-types.md)                 | Database types generated with kysely-codegen (stage-scoped number)              | PROPOSED | 2026-12-03 |

An ADR file carries: the status and the date in its first lines, `Context`, `Decision`,
`Consequences`, the evidence behind it, and how to reverse it. ADR-0018 is the one file that carries
all five sections; ADR-0021 and ADR-0022 carry `Context`, `Decision`, `Consequences` and a source or
reference list, with no evidence or reversal section; ADR-S03 states why it is removable in one commit.

## The M1 decision log (D1–D17)

One table in [docs/architecture/decisions.md](../architecture/decisions.md), with the enforcement
place named for each row. Read it before changing anything about data, verification or licences.

| ID  | Decision in one line                                                                                                                   | Status   |
| --- | -------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| D1  | PostgreSQL is the only read source for catalogue data; search runs in the database                                                     | accepted |
| D2  | Every value has a source; `NULL` beats a guess                                                                                         | accepted |
| D3  | A record is `verified` only through `fn_approve_verified`, with reviewer and confidence 90–100                                         | accepted |
| D4  | `verification_audit` is append-only                                                                                                    | accepted |
| D5  | 3D licences: CC0, CC-BY and an explicit commercial licence only; ShareAlike and the rest refused                                       | accepted |
| D6  | A 3D model is eligible at 70/100, scored on seven weighted criteria with hard gates                                                    | accepted |
| D7  | The reduction target measures achievable savings against geometry, not textures                                                        | accepted |
| D8  | Mercedes-Benz 3D is refused; its data and name stay                                                                                    | accepted |
| D9  | Images: no unlicensed file, every record carries source, licence, attribution and date                                                 | accepted |
| D10 | Architecture documentation is generated from the migrated schema, not from memory                                                      | accepted |
| D11 | One database role for everything, per-spec multi-source provenance and stored licence text are M2 debt                                 | deferred |
| D12 | Migration numbers are reserved in a register before they are written                                                                   | accepted |
| D13 | The legal documents are drafts, not published policy                                                                                   | recorded |
| D14 | The company registry and its outreach record are tables, and the admin API reads the database                                          | accepted |
| D15 | `manufacturers` carries its own provenance: `source_id` and the verification columns, backfilled from the audit log                    | accepted |
| D16 | Every new table carries `verification_status` unless it is user-generated (push tokens and notification preferences are the exception) | accepted |
| D17 | Push notifications are opt-in per browser and per category; the VAPID key pair lives in the environment                                | accepted |

All seventeen rows, with the evidence and the enforcement place, are in
[docs/architecture/decisions.md](../architecture/decisions.md).

## The Stage 02 decision list (D-02-01 … D-02-06)

Stage 02's decisions and assumptions, in [docs/DECISIONS-STAGE-02.md](../DECISIONS-STAGE-02.md).
That file's own status line is **NOT APPROVED**: the owner approves or changes each one.

| ID      | Decision in one line                                                           |
| ------- | ------------------------------------------------------------------------------ |
| D-02-01 | Primary button colour `#2F6BFF` → `#1F57E0` for 4.5:1 contrast                 |
| D-02-02 | The real Stage 01 schema v1.3.1 is the source of truth, not the order's sketch |
| D-02-03 | `auth_sessions` added in migration 0002 for refresh sessions                   |
| D-02-04 | node-pg-migrate with raw SQL, not Prisma or Drizzle                            |
| D-02-05 | The seed is content level 1, not "L3"                                          |
| D-02-06 | Seed values are only numbers printed in the cited manufacturer document        |

The same file also lists the assumptions taken where the order was unclear (NestJS v11, no `/api`
prefix, in-memory rate limiting, no register endpoint, Cairo/Inter/Space Grotesk fonts).

## Records that exist outside this branch

These are written and, in several cases, accepted, but their files are not on `feat/vision-phase-a`
yet. The link goes to the pull request or branch that carries the file, because a link to a file
that is not on this branch would be a dead link.

| ID       | Decision                                                                                      | Where it lives                                                                                                                                                                                                 |
| -------- | --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ADR-0001 | Display status is a separate axis from licence status (DRAFT)                                 | [PR #143](https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/143), restated in [PR #160](https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/160) |
| ADR-0002 | Vehicle data comes from open sources, collected by script                                     | [PR #168](https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/168)                                                                                                               |
| ADR-0003 | Where vehicle pictures may come from, and which may be shown                                  | [PR #168](https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/168)                                                                                                               |
| ADR-0004 | Part fitment is sparse: three tables, three levels of certainty                               | [PR #168](https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/168)                                                                                                               |
| ADR-0005 | Service centres start at ten documented entries, grow to a hundred                            | [PR #168](https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/168)                                                                                                               |
| ADR-0006 | Search runs inside PostgreSQL, trigram matching and an Arabic synonym dictionary              | [PR #168](https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/168)                                                                                                               |
| ADR-0007 | A price is shown in the currency its source stated, never converted                           | [PR #168](https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/168)                                                                                                               |
| ADR-0008 | Images and 3D models are stored in Cloudflare R2, free tier                                   | [PR #168](https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/168)                                                                                                               |
| ADR-0009 | The hosted database is Neon Free                                                              | [PR #168](https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/168)                                                                                                               |
| ADR-0010 | Contact, inquiry and wrong-information reports are one internal system                        | [PR #168](https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/168)                                                                                                               |
| ADR-0011 | Two interface languages, one technical glossary, data keeps its own language                  | [PR #168](https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/168)                                                                                                               |
| ADR-0012 | Free drafts now, an Egyptian lawyer's review before any public launch                         | [PR #168](https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/168)                                                                                                               |
| ADR-0013 | Every record carries seven verification fields, and every change is audited                   | [PR #168](https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/168)                                                                                                               |
| ADR-0014 | Accounts do favourites, comparison, saved 3D designs and inquiries; ratings and messages wait | [PR #168](https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/168)                                                                                                               |
| ADR-0015 | Work runs in seven parallel groups; no duration is stated that was not measured               | [PR #168](https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/168)                                                                                                               |
| ADR-0016 | One admin dashboard with fifteen sections and three roles                                     | [PR #168](https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/168)                                                                                                               |
| ADR-0017 | The 3D studio is Three.js over licensed GLB models                                            | [PR #168](https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/168)                                                                                                               |
| ADR-0018 | Image licence policy (second file carrying the number 0018)                                   | [PR #169](https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/169)                                                                                                               |
| ADR-0019 | 3D asset licence policy                                                                       | [PR #169](https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/169)                                                                                                               |
| ADR-S06  | Drawn illustrations in the 57-model catalogue                                                 | branch `feat/vision-catalogue-preview`, file `docs/adr/ADR-S06-catalogue-57-illustrations.md` (no open pull request)                                                                                           |

## Numbers

- The next free number is **ADR-0023**. `0020` is unused and stays unused: a number is never reused.
- A stage-scoped decision takes an `ADR-S<n>` number instead of a sequential one (`ADR-S03`,
  `ADR-S06`), so a stage's records do not consume the global sequence.
- **Two files carry the number 0018**: `ADR-0018-cc-by-sa-refused.md` is on this branch and accepted;
  `ADR-0018-image-license-policy.md` is on PR #169 and also accepted. The second one renumbers before
  it merges, and the register is this index.
- A superseded ADR is not deleted. It gets `Status: SUPERSEDED by ADR-nnnn` and stays readable.

## Adding a record

1. Take the next number. Write `docs/adr/ADR-nnnn-short-slug.md`.
2. Open with the title, `Status:` (one of the words above, with who decided and when), and the date.
3. Sections: `Context` (what forced a decision), `Decision` (what is now true), `Consequences` (what
   it costs and what it rules out), `Evidence` (the commands, files or runs behind it), and `How to
reverse it`.
4. Add the row to this index in the same pull request. An ADR that is not in the index does not exist
   for the next reader.
5. If the decision changes a number, a command or a path elsewhere, change that document in the same
   pull request.
