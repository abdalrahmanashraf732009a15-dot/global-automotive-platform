# Decisions — the ADR index

**بالعربي:** فهرس قرارات الهندسة (ADR). كل قرار له رقم وملف وحالة، وما يلغي ما قبله مكتوب صريحًا. القرارات التي يملكها المالك تُنقل بكلماته ووقتها ورقم رسالته.

**بالعربي (12 ديسمبر 2026):** أُضيفت في هذا الفرع مجموعة قرارات M0، وهي ADR-0002 إلى ADR-0017، من أمر المسؤول رقم 005. أربعة عشر قرارًا حالتها ACCEPTED، واثنان DRAFT محجوبان على قرار المالك: ADR-0003 (سياسة صور السيارات) و ADR-0012 (المراجعة القانونية قبل الإطلاق). ADR-S06 و ADR-0001 لم يُعدَّلا.

An ADR records a decision that was taken, the reasoning that will not survive in the code, and what the decision does not cover. Status is one of:

- **PROPOSED** — written by an engineer, not yet decided.
- **DRAFT** — needs the owner; his answer decides it.
- **ACCEPTED** — decided, by the owner or by the repository's own rules, with the evidence recorded.
- **SUPERSEDED by ADR-NNNN** — replaced; the old text stays as written.
- **REJECTED** — considered and refused, with the reason.

## Index

| ADR      | Title                                                                                                   | Status                                                                           | Where the text lives                                                                                    |
| -------- | ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| ADR-S03  | Generated database types (`kysely-codegen`) and the drift check                                         | PROPOSED                                                                         | `docs/adr/ADR-S03-db-types.md` (this branch)                                                            |
| ADR-S06  | Drawn illustrations in the 57-model research catalogue                                                  | ACCEPTED by the owner, 2026-12-11 01:44 Cairo                                    | `docs/adr/ADR-S06-catalogue-57-illustrations.md` on branch `feat/vision-catalogue-preview` (not merged) |
| ADR-0001 | Display status is a separate axis from licence status                                                   | DRAFT - pending Owner decision; blocked on 8 image decisions listed in the ADR   | `docs/adr/ADR-0001-display-status-vs-license.md` (this branch)                                          |
| ADR-0002 | Vehicle data comes from open sources, collected by script                                               | ACCEPTED                                                                         | `docs/adr/ADR-0002-vehicle-data-sources.md`                                                             |
| ADR-0003 | Where vehicle pictures may come from, and which may be shown                                            | DRAFT - blocked on the owner's picture decisions                                 | `docs/adr/ADR-0003-vehicle-images.md`                                                                   |
| ADR-0004 | Part fitment is sparse, in three tables, at three levels of certainty                                   | ACCEPTED                                                                         | `docs/adr/ADR-0004-sparse-fitment.md`                                                                   |
| ADR-0005 | Service centres start at ten documented entries and grow to a hundred                                   | ACCEPTED                                                                         | `docs/adr/ADR-0005-service-centers.md`                                                                  |
| ADR-0006 | Search runs inside PostgreSQL, with trigram matching and an Arabic synonym dictionary                   | ACCEPTED                                                                         | `docs/adr/ADR-0006-arabic-search.md`                                                                    |
| ADR-0007 | A price is shown in the currency its source stated, with the date, and is never converted               | ACCEPTED                                                                         | `docs/adr/ADR-0007-currency-display.md`                                                                 |
| ADR-0008 | Images and 3D models are stored in Cloudflare R2, free tier                                             | ACCEPTED                                                                         | `docs/adr/ADR-0008-cloudflare-r2-storage.md`                                                            |
| ADR-0009 | The hosted database is Neon Free                                                                        | ACCEPTED                                                                         | `docs/adr/ADR-0009-neon-database.md`                                                                    |
| ADR-0010 | Contact, general inquiry and wrong-information reports are one internal system                          | ACCEPTED                                                                         | `docs/adr/ADR-0010-contact-system.md`                                                                   |
| ADR-0011 | Two interface languages, one technical glossary, and data that keeps its own language                   | ACCEPTED                                                                         | `docs/adr/ADR-0011-bilingual-ui-and-glossary.md`                                                        |
| ADR-0012 | Free drafts now, an Egyptian lawyer's review before any public launch                                   | DRAFT - the review is a paid service and the launch is the owner's               | `docs/adr/ADR-0012-legal-review-before-launch.md`                                                       |
| ADR-0013 | Every record carries seven verification fields, and every change is audited                             | ACCEPTED                                                                         | `docs/adr/ADR-0013-vdv-verification.md`                                                                 |
| ADR-0014 | Accounts do favourites, comparison, saved 3D designs and inquiries; ratings, comments and messages wait | ACCEPTED - comparison is recorded against an earlier owner deferral, see the ADR | `docs/adr/ADR-0014-account-scope.md`                                                                    |
| ADR-0015 | Work runs in seven parallel groups, and no duration is stated that was not measured                     | ACCEPTED                                                                         | `docs/adr/ADR-0015-time-planning-groups.md`                                                             |
| ADR-0016 | One admin dashboard with fifteen sections and three roles                                               | ACCEPTED - two naming gaps recorded in the ADR                                   | `docs/adr/ADR-0016-admin-dashboard.md`                                                                  |
| ADR-0017 | The 3D studio is Three.js over licensed GLB models, seven features in M0 and thirteen in M8             | ACCEPTED                                                                         | `docs/adr/ADR-0017-3d-studio.md`                                                                        |

ADR-S06 remains on its own branch and is not copied or changed here. ADR-0001 is included on this branch with its status and pending owner decisions made explicit.

**ADR-S06 (ACCEPTED).** The 57-model research catalogue on `feat/vision-catalogue-preview` keeps its drawn illustrations, each card carrying a generated-illustration badge and the page a note saying they are drawings, not licensed photography. The decision covers that catalogue only. The 2026-12-10 rule stands everywhere else: a project-generated picture of a real manufacturer's model is not served on the site's own catalogue cards, and those cards stay placeholders. It does not cover publishing, merging, deploying, licensing the illustrations out, or any other picture in the project.

**ADR-0001 (DRAFT - pending Owner decision).** Eight image decisions remain open: image path, Arabic badge text, display 24 or 20 images, C180 and Sunny, market scope, workshops/dealers, site logo, and Facebook. Phase A merge and public-site image display remain blocked. Two owner answers about generated pictures, a day apart, cannot both be the serving rule: the 2026-12-10 answer (no generated picture stands in for a real model) and the 2026-12-11 order (they may be shown with an AI badge and a reason that names generation). ADR-0001 records both and decides neither. What it does propose is the structural split — `display_status` (`not_displayed` by default, `displayed`, `withheld`) with a mandatory reason and an audit table, so a picture can be withheld without touching its licence, and displayed without being published. It states in its own text that it does not replace, amend or reinterpret ADR-S06.

## The M0 decision set (ADR-0002 to ADR-0017)

Order 005 of 2026-12-12 (§3) records the owner's fifteen decisions and the 3D Studio specification as sixteen ADRs. Fourteen are ACCEPTED on the supervisor's authority, because they are engineering decisions inside rules the owner already set. Two are DRAFT because the subject itself belongs to the owner: **ADR-0003** (which pictures may come from where, and whether a generated picture may stand in for a real model) and **ADR-0012** (a paid legal review before launch, against a zero budget).

Every ADR in the set carries the six sections the order requires: Status, Context, Decision, Consequences, Source, Date. Where a decision in the order contradicts a decision already recorded here, the ADR says so in its own text and the item is listed under **Open corrections** below; nothing in the set silently overrides an earlier answer, and ADR-S06 and ADR-0001 are untouched.

Two limits on the set, stated so a reader does not over-read it:

- The order cites the owner's file `VISION-Phase-1.txt` (15 decisions). That file is not in this repository, so each ADR's Source section quotes the order's own one-line summary and the repository facts the decision rests on, and says so. If the owner's file says more than its summary, the ADR has to be amended from it.
- ADR-0015 names seven planning groups A to G and ADR-0016 names fifteen dashboard sections; neither list is enumerated in the order text this repository has. Both ADRs record the gap instead of inventing the contents.

## Decisions recorded outside `docs/adr`

| Where                              | What it holds                                                                                                                                                                                                                                               |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/DECISIONS-STAGE-02.md`       | D-02-01 to D-02-06 plus the stage's assumptions: button colour for contrast, the real 64-table schema instead of the order's sketch, `auth_sessions`, `node-pg-migrate` with raw SQL, the seed at content level 1, seed values only from the cited document |
| `docs/reports/VISION-REVIEW.md` §ح | The reviewer's picture decision of 2026-12-10 15:56, what it changed in code, and the four picture categories with counts                                                                                                                                   |
| `SECURITY.md`                      | The security rules the code is held to (Argon2id, rotating refresh sessions, redaction, private vulnerability reports)                                                                                                                                      |
| `CONTRIBUTING.md`                  | Branch and commit rules, the gate to run before a push, and the rule that a schema change is a new migration                                                                                                                                                |

## Adding an ADR

1. Take the next free number: `ADR-NNNN`. `ADR-SNN` is the stage-scoped form used by the earlier stages and is closed to new use.
2. Copy the template below into `docs/adr/ADR-NNNN-<slug>.md`.
3. Add the row to the index above in the same commit.
4. If the decision belongs to the owner, the status is **DRAFT** and the ADR quotes his words with the channel, the Cairo time and the message id. An order that arrives second does not automatically settle a disagreement with an earlier answer: record both and ask him which one governs.
5. If it replaces an earlier ADR, say **SUPERSEDED by ADR-NNNN** in the old one's status line and update both index rows. Never edit the old text otherwise.

### Template

```markdown
# ADR-NNNN: <title in one line>

**Status:** PROPOSED | DRAFT | ACCEPTED | SUPERSEDED by ADR-NNNN | REJECTED
**Date:** YYYY-MM-DD
**Deciders:** who actually decides this (the owner, an engineer, the repository's rules)
**Related:** other ADRs, by id and one line on how they relate

## Context

What is true today, with file paths and measured numbers. What problem the decision answers,
and what the alternatives were.

## Decision

The decision in the present tense. Numbered when it has parts.

## Consequences

What becomes easier, what becomes harder, what it costs, and what now has to be true.

## What this ADR does not decide

The questions a reader will assume were settled and were not.

## Evidence

Commands and their output, file paths, or the owner's message with channel, time and id.
```

## Open corrections

Disagreements found while writing the program docs. The tree wins; each line is a candidate fix in its own PR, not something these docs changed.

1. **ADR-S06 is not superseded.** Its status is ACCEPTED, and ADR-0001 says in its own text that it does not replace, amend or reinterpret it. If the intent is for ADR-0001 to supersede ADR-S06, that is the owner's decision and ADR-0001's text has to change with it.
2. **`apps/web/src/lib/catalogue.ts` header says "152 records in, 109 out".** The file's own `catalogue_eligible` flag yields 111. The comment predates the 12:45Z snapshot.
3. **`docs/ops/local-setup.md` expects "Swagger UI, 16 operations".** The tree has 18 handlers across 9 controllers.
4. **The CI database job is labelled "76 constraint tests".** `EXPECTED` in `packages/db/src/test-constraints.ts` is 87 result rows (86 `expect_*` calls plus one row a partial-index test inserts). The label is stale; the assertion is the real gate.
5. **`apps/web/src/app/[locale]/markets/page.tsx` describes "the same 54-record catalogue".** The snapshot holds 152 records and the catalogue shows 111.
6. **CC BY-SA and generated pictures are accepted in two places and refused in a third.** ADR-0018 (WP6) accepts `wikimedia` including CC BY-SA and a `generated` class; ADR-0003 treats CC BY-SA as not publishable and leaves the generated class to ADR-0001; the owner's 2026-12-08 rule (recorded in `docs/reports/VISION-REVIEW.md` §ح) allows neither a CC BY-SA photograph nor a generated picture standing in for a real car. One of the three has to change, and only the owner can say which.
7. **The R2 setup asks for a WebP conversion that the owner forbids.** Order 005 §2 WP2.3 says "Convert to WebP on upload (AVIF later)"; the annex to the same order restates the owner's constraint that no image is converted to AVIF or WebP, and WP1.2 was cancelled for it. ADR-0008 records the storage decision and excludes the conversion step until the constraint is settled.
8. **Three roles or four.** ADR-0016 records "three roles"; `packages/db/migrations/0002_auth_sessions_and_roles.sql` seeds `user`, `moderator` and `admin` in a `roles` table; WP4's `users.role` column allows `user`, `editor`, `reviewer` and `admin`. The admin dashboard cannot be built against two role models.
9. **Comparison is deferred by the owner and in scope by the order.** The 2026-12-08 scope deferred comparison and the garage past the first launch; order 005 §3 row 13 lists comparison inside the basic account scope. ADR-0014 records both and leaves the choice to the owner.
10. **The 3D studio's "4 in-house models" do not exist.** Order 005's annex assumes four in-house models; the repository has two CC-BY-4.0 models by outside authors, recorded as "spike only, NOT approved for production use" in `docs/licenses/3d-models.json`. ADR-0017 states the gap.
11. **The old `README.md` described Stage 02** and a 5-vehicle catalogue. It has been replaced by measured numbers; the 5 vehicles are the seed, not the catalogue.
