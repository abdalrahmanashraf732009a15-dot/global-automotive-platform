# Hour-20 index

> **خلاصة عربية:** فهرس الساعة العشرين: كل مُخرَج موجود، والفرع والـhead الذي يحمله، وحالته، والفجوات والأخطاء المسجّلة في البرنامج.

Written 2026-12-06 at 01:15 EET. One page: what exists, where it is, which head it is on, and what is
still missing or wrong. Every figure here is copied from the artifact that holds it, and the artifact is
named beside it, so a reader can check any number in this page against the file or the run it came from.

**A verdict names a head, not a PR.** Every row below therefore states the head a verdict was given on
and whether that is still the head.

## Artifacts

| Phase | Artifact                                                    | Branch @ head                    | PR  | Run(s) and job table                                                                     | State                                                  |
| ----- | ----------------------------------------------------------- | -------------------------------- | --- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| 0     | CI job table on `777a192`                                   | `feat/s04-studio-compare-fitment-r2` @ `777a192` | #61 | 47575316128 and 47575316387, both 8/8 success                                            | green; merge is the owner's decision                   |
| 1     | A15 real-device row and Gmail removal                       | `docs/real-device-a15-row` @ `6f43dbc`           | #63 | 47576396060, 8/8 success; earlier head `cc116da` run 47575763167 failed lint, fixed      | green, no verdict yet                                  |
| 1     | Evidence index                                              | `docs/evidence-index` @ `a519c0b`                | #64 | 47575765377 (`ada62b3`), 47577201066 (`3f19719`), 47578764072 (`a519c0b`), each 8/8      | green on all three heads                               |
| 1     | Defect register, UI-01 closed by rendering, UI-02 rewritten | `docs/s04-defects-register` @ `d786abf`          | #35 | 47580577033, 8/8 success; `7fd3ac9` run 47580334372 cancelled; `012e14d` run 47577599159 8/8 | green head, but the verdict names `012e14d`            |
| 2     | Nine `/studio/measure` runs, EMULATED                       | recorded in `docs/evidence/INDEX.md` @ `a519c0b` | #64 | 47578764072 carries the file                                                             | recorded; the A15 row was empty at that head. The row is filled on this branch; the three runs were taken at head `8525b8b`                      |
| 2     | UI-02 switch sequence repeat                                | in `docs/stage-04/DEFECTS.md` @ `d786abf`        | #35 | 47580577033                                                                              | recorded                                               |
| 2     | Arabic Lighthouse readings across seven runs                | in `docs/evidence/INDEX.md` @ `a519c0b`          | #64 | seven runs listed in that section                                                        | recorded; cause of the 0.890 unverified                |
| 3     | Studio launch gate audit, spec port, C1 test, evidence tree | `docs/studio-launch-gate-audit` @ `b85c6be`      | none | n/a (no PR by design)                                                                   | complete, not proposed for merge                       |
| 4     | Eighteen-PR inventory                                       | `docs/pr-inventory` @ `b5a8d00`                  | none | n/a (no PR by design)                                                                   | complete; dispositions deliberately not written        |
| 5     | T5.1 LOD brief, T5.2 Next 16 brief, T5.3 reuse terms, T5.4, T5.5 | `docs/phase5-briefs` @ `79c125a`             | none | n/a (no PR by design)                                                                   | complete, no recommendation made                       |

The PRs that were not part of this programme are untouched: #62 is the design pass, a draft at
`98c39cc`. It is a draft, it is not part of this programme, and it is not to be merged without the
owner's word.

## Gaps, named

- **The A15 row is filled on this branch, and it is not equal in standing to the rows that carry heads.**
  The A15 numbers from the owner's own SM-A155F/DSN were taken at head `8525b8b` and are in
  `docs/evidence/INDEX.md`. The separate numbers from the Drive-hosted page run on 2026-12-04 carry no
  head SHA, so no head can be named for those: a number nobody can tie to a commit is a memory of a
  number, not evidence. The filled `/studio/measure` row is the real-device one; the nine runs on a
  GPU-less host through SwiftShader are labelled EMULATED and do not fill it.
- **The 0.890 `/ar` performance reading has no verified cause.** Seven later runs did not reproduce it;
  the first of three readings is below 0.95 in six of those seven, and the median of 3 absorbs that.
  A same-head repeat is not available to this account.
- **T3.2 is blocked by design.** It needs base main after #61 lands, and #61 is the owner's merge
  decision.
- **#35's verdict does not name its head.** The head is `d786abf` (green, run 47580577033) and the
  verdict names `012e14d` (green, run 47577599159). Only the reviewer can resolve that.
- **UI-03 is proven on the coupe and untested on the other three vehicles.** The defect is in the LOD
  generation pipeline, not the renderer; the register row names the two meshes to check first.
- **The design pass is paused** at `98c39cc` by the owner's instruction.

## Errors found in this programme, named so they are not repeated

- **A two-number `git rev-list --left-right --count` was read inverted**, and a PR's tree was described
  as already being in main when the count said the opposite. The corrected reading is in the inventory.
- **A docs-only commit failed the lint job** on `cc116da`; the cause was prettier on a markdown table
  the commit itself added, not the environment. Fixed in `6f43dbc`.
- **A report sentence mixed two runs**: the A15 ratios were stated as if they were the `777a192`
  sequence, and the explanation for one run's numbers was allowed to cover the other's. Corrected
  before delivery; the rule that came out of it is the one at the top of this page.
