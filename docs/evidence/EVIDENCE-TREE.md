# The #49 / #56 evidence tree: what it produced, what still means anything, where it belongs

T3.3. Both PRs merged into `feat/s04-studio-compare-fitment`, not into `main`: #49 at `8449637`
(head `b6ade1d`) and #56 at `d63a2ec` (head `f2ac3ca`). Neither tree is on `main` today, and PR #61,
the studio stack replayed onto main, does not carry either: its head `777a192` has 72 files under
`docs/evidence` and none of the paths below.

Read from the two merged heads and from `origin/main` on 2026-12-06.

## #49 — three e2e specs

| Item                                | Disposition | Why                                                                                                                   |
| ----------------------------------- | ----------- | --------------------------------------------------------------------------------------------------------------------- |
| `studio-launch-gate.spec.ts`        | kept        | The gate itself. Absent from `main`. Ported unchanged to this branch at `2153168`, with one added assertion (C1).     |
| `studio-fallback.spec.ts`           | not moved   | Code, not evidence. `main` has a version that is 11 lines behind A's; which version wins is the T3.2 PR's business.    |
| `studio.spec.ts`                    | not moved   | Same: `main`'s copy is 7 lines behind A's, and it is code rather than evidence.                                        |

## #56 — the evidence tree

| Item                                                              | Disposition | Why                                                                                                                        |
| ----------------------------------------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------- |
| `docs/evidence/INDEX.md`                                          | replaced    | Superseded by the index on the `docs/evidence-index` branch, which carries the per-head CI table, the row types, the nine `/studio/measure` runs and the `/ar` Lighthouse readings. |
| `docs/evidence/e2e/studio-fallback-fb33049/README.txt`            | kept        | The before-picture of the fallback failure that the same PR fixed. Only meaningful next to the other two files.            |
| `docs/evidence/e2e/studio-fallback-fb33049/error-context.md`      | kept        | Same run, same reason.                                                                                                     |
| `docs/evidence/e2e/studio-fallback-fb33049/test-failed-1.png`     | kept        | Same run, same reason; 94 KB, the actual screenshot of the failure.                                                        |
| `docs/evidence/lighthouse/ci-run-47529838869-at-6f6cce4.md`       | kept        | A summary that names its run and its head in the filename, which is what makes it usable a month later.                    |
| `docs/evidence/lighthouse/ci-run-47529838869-at-6f6cce4/lh_*.json` (8 files) | kept | The only Lighthouse copies in either tree whose path names the run and the head.                                            |
| `docs/evidence/lighthouse/lh_*.json` (8 loose files)              | dropped     | No head and no run in the filename or in the file, so they cannot be attributed to a commit. Four of them are already on `main`. The gate script now empties the report directory before each run so leftovers stop riding along in the artifact. |
| `docs/evidence/lighthouse/lighthouse-console-LOCAL-38233df.txt`   | kept        | Console of the owner's local gate run, with the head in the name.                                                          |
| `docs/evidence/lighthouse/owner-pc-38233df.md`                    | kept        | The only record of the owner-PC row.                                                                                       |
| `docs/evidence/lighthouse/real-device.md`                         | kept, empty | **This file says "No data yet" and holds nothing.** It is not the source of the 2026-12-04 A15 run: that run's numbers came from a Drive-hosted copy of the real-device page, and they are recorded in `docs/REAL_DEVICE_SHEET.md`. Do not read this path as evidence of a measurement. |
| `docs/evidence/lighthouse/reviewer-sandbox.md`                    | kept        | The reviewer's sandbox row.                                                                                                |
| `docs/evidence/studio/studio-spec-console-LOCAL-38233df.txt`      | kept        | Console of the studio spec at that head.                                                                                   |

## What was left where it was

A's tree also holds `docs/evidence/studio-fixtures/*` and
`docs/evidence/lighthouse/lighthouse-eight-urls-LOCAL-38233df.txt`. Neither path is in #56's file
list, so neither is part of this task, and both stay on the branch they are on.

## Two decisions, stated as decisions

**The drop rule.** The eight loose `lh_*.json` were dropped because neither the filename nor the
file itself names a head or a run, so they cannot be attributed to a commit. That is the test: a
number nobody can tie to a commit is not evidence, it is a memory of a number. This is a rule applied
to these files, not tidying.

**The kept files stay at their original paths.** They sit under `docs/evidence` exactly where they sat
on A, so a reference written months ago, in the register or in a report, still resolves. Nobody should
move them into a tidier folder later: that would break every reference that points at them.

## The finding this task produced

#49 and #56 are merged into `feat/s04-studio-compare-fitment` and neither is on `main`, and PR #61
does not carry either. So the reviewer's own merged work, including the gate spec that T3.2 exists to
satisfy, lives only on a feature branch. That is why T3.2 cannot simply run the spec against `main`:
the spec is not there, and the build `main` produces would fail four of its assertions.

## Where the kept files are now

On this branch, at the same paths they had on A, so a reference to
`docs/evidence/lighthouse/ci-run-47529838869-at-6f6cce4/lh_ar.json` keeps working. Nothing was
renamed, and no file's contents were edited.
