# Decisions — the ADR index

**بالعربي:** فهرس قرارات الهندسة (ADR). كل قرار له رقم وملف وحالة، وما يلغي ما قبله مكتوب صريحًا. القرارات التي يملكها المالك تُنقل بكلماته ووقتها ورقم رسالته.

An ADR records a decision that was taken, the reasoning that will not survive in the code, and what the decision does not cover. Status is one of:

- **PROPOSED** — written by an engineer, not yet decided.
- **DRAFT** — needs the owner; his answer decides it.
- **ACCEPTED** — decided, by the owner or by the repository's own rules, with the evidence recorded.
- **SUPERSEDED by ADR-NNNN** — replaced; the old text stays as written.
- **REJECTED** — considered and refused, with the reason.

## Index

| ADR      | Title                                                           | Status                                        | Where the text lives                                                                                    |
| -------- | --------------------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| ADR-S03  | Generated database types (`kysely-codegen`) and the drift check | PROPOSED                                      | `docs/adr/ADR-S03-db-types.md` (this branch)                                                            |
| ADR-S06  | Drawn illustrations in the 57-model research catalogue          | ACCEPTED by the owner, 2026-12-11 01:44 Cairo | `docs/adr/ADR-S06-catalogue-57-illustrations.md` on branch `feat/vision-catalogue-preview` (not merged) |
| ADR-0001 | Display status is a separate axis from licence status | DRAFT - pending Owner decision; blocked on 8 image decisions listed in the ADR | `docs/adr/ADR-0001-display-status-vs-license.md` (this branch) |

ADR-S06 remains on its own branch and is not copied or changed here. ADR-0001 is included on this branch with its status and pending owner decisions made explicit.

**ADR-S06 (ACCEPTED).** The 57-model research catalogue on `feat/vision-catalogue-preview` keeps its drawn illustrations, each card carrying a generated-illustration badge and the page a note saying they are drawings, not licensed photography. The decision covers that catalogue only. The 2026-12-10 rule stands everywhere else: a project-generated picture of a real manufacturer's model is not served on the site's own catalogue cards, and those cards stay placeholders. It does not cover publishing, merging, deploying, licensing the illustrations out, or any other picture in the project.

**ADR-0001 (DRAFT - pending Owner decision).** Eight image decisions remain open: image path, Arabic badge text, display 24 or 20 images, C180 and Sunny, market scope, workshops/dealers, site logo, and Facebook. Phase A merge and public-site image display remain blocked. Two owner answers about generated pictures, a day apart, cannot both be the serving rule: the 2026-12-10 answer (no generated picture stands in for a real model) and the 2026-12-11 order (they may be shown with an AI badge and a reason that names generation). ADR-0001 records both and decides neither. What it does propose is the structural split — `display_status` (`not_displayed` by default, `displayed`, `withheld`) with a mandatory reason and an audit table, so a picture can be withheld without touching its licence, and displayed without being published. It states in its own text that it does not replace, amend or reinterpret ADR-S06.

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
6. **The old `README.md` described Stage 02** and a 5-vehicle catalogue. It has been replaced by measured numbers; the 5 vehicles are the seed, not the catalogue.
