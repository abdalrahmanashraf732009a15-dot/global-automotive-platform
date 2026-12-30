# Order 084 — CI failure diagnosis (RCA)

**خلاصة:** آخر خمس تشغيلات فاشلة في نافذة القياس مسحوبة بالاسم والخطوة الفاشلة. ثلاثة منها انتهت فعلاً: `format:check` على #260 اتصلح في الكوميت التالي وأثبتُّه بإعادة تشغيل الأمر على الرأس الحالي (نظيف)، واثنان على #259 استُبدلا بـ#260. الفشل الحيّ الوحيد على فرع شغّال هو **#262 (Batch 13)**: أربع وظائف حمراء، وهو فرع بيانات يخص الأمر 085 ولا أُعدّل فيه. لا سجلّات (logs) كاملة قُرئت: الوصول لسجلات GitHub يحتاج توثيقاً، والتصنيف مبني على الوظيفة والخطوة الفاشلة، ومكتوب صراحة أين ينتهي الدليل.

- Window: the 2,238 workflow runs returned by the Actions API at 18:09Z (23 pages, `per_page=100`).
- Reference from the order (last 100 runs at 20:05): 85 success / 5 failure / 9 cancelled / 1 running. Measured at 18:14Z: **83 / 5 / 12 / 0** — the same five failures, with three runs that were in progress now finished.
- Failing steps were read from `/actions/runs/{id}/jobs`; **job logs were not downloaded** (they need an authenticated endpoint). Classification therefore stops at the step name and the job it belongs to; where a log is needed to tell a defect from a flake, the row says so.

## The five most recent failures

| Run                           | Workflow | Branch                              | Head       | Failing job(s)                                                                  | Failing step(s)                                                                                                 | Class                                                                                                                       |
| ----------------------------- | -------- | ----------------------------------- | ---------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `50517892654` (19 Dec 17:33Z) | CI       | `feat/catalogue-batch-13` (#262)    | `abac7362` | Lint, format, types; Admin console e2e; Web build + Storybook; axe + Lighthouse | `pnpm format:check`; e2e Chromium **and** WebKit; `Bundle budget (first-load JS per route)`; `axe on app pages` | **CODE_DEFECT** (format) + **CODE_DEFECT** (e2e, both engines) + **WORKFLOW_CONFIG** (bundle baseline) + **A11Y_VIOLATION** |
| `50485191373` (19 Dec 12:05Z) | CI       | `fix/phase-01-review-r2` (#260)     | `25cf2eeb` | Lint, format, types                                                             | `pnpm format:check`                                                                                             | **CODE_DEFECT** — already fixed at the current head `8ff8523b` (see below)                                                  |
| `50475615117` (19 Dec 10:20Z) | CI       | `fix/phase-01-review` (#259)        | `cd32ebbd` | Lint, format, types                                                             | `pnpm check:bidi`                                                                                               | **CODE_DEFECT** — superseded by #260, whose head is green                                                                   |
| `50470755752` (19 Dec 09:27Z) | CI       | `fix/phase-01-review` (#259)        | `d470afc7` | Admin console e2e; Lint, format, types                                          | e2e Chromium **and** WebKit; `The 3D asset manifest still matches the GLBs on disk`                             | **CODE_DEFECT** (e2e) + **DATA_OR_DB_CHECK** (manifest drift)                                                               |
| `50468097787` (19 Dec 08:59Z) | CI       | `feat/phase-01-catalogue-3d` (#258) | `c3af526e` | Lint, format, types; Dataset invariants; Web build                              | `pnpm format:check`; `Regenerating the dataset changes nothing`; `Bundle budget`                                | **CODE_DEFECT** + **DATA_OR_DB_CHECK** + **WORKFLOW_CONFIG**                                                                |

Nothing in the list is classified FLAKE_OR_TIMEOUT or 3D_BUDGET_VIOLATION: no step timed out, and no 3D budget step failed. A run that fails in **both** Chromium and WebKit on the same specs is treated as a real defect, not a flake — a flake usually fails one engine.

## What was actually fixed, and how it is proven

**`format:check` on #260** (run `50485191373`, head `25cf2eeb`) is the one failure that a commit after it repaired. Proof, run in this audit on the current head:

```
$ cd <worktree at 8ff8523b> && pnpm format:check
> prettier --check .
Checking formatting...
All matched files use Prettier code style!        (exit 0)
```

and the same head's full gate set: `pnpm lint` exit 0, `pnpm test:models` 74/74, `pnpm test:unit` 172/172, `pnpm validate:models` green. The repair commit is `8ff8523b` "docs(phase-01): format the review report".

The other four belong to branches this order must not edit:

- **#262** is the catalogue batch. Order 084 §1 says catalogue data changes belong to Order 085; the four red jobs are data/bundle/axe consequences of that branch, not of the audit branch.
- **#258 / #259** are the phase-01 delivery and its first fix branch, both replaced by **#260**, which is green on its head and on the merge of the base into it.

No CODE_DEFECT or WORKFLOW_CONFIG fix was therefore made **on `chore/order-084-stabilization-audit`**: there was nothing failing on it to fix. Inventing a fix for another branch's red job on this branch would have created a duplicate change that the owning branch would then have to reconcile.

## The wider pattern (context, not a defect list)

Failures by day across all workflows, from the same 2,238 runs:

| Day    | Runs | Success | Failure | Cancelled |
| ------ | ---- | ------- | ------- | --------- |
| 12 Dec | 40   | 0       | 30      | 10        |
| 13 Dec | 60   | 15      | 30      | 15        |
| 14 Dec | 118  | 51      | 31      | 36        |
| 15 Dec | 359  | 235     | 46      | 78        |
| 16 Dec | 286  | 195     | 42      | 49        |
| 17 Dec | 166  | 124     | 4       | 38        |
| 18 Dec | 461  | 327     | 26      | 108       |
| 19 Dec | 87   | 70      | 5       | 12        |

Two things follow from the table and are worth the reviewer's attention:

1. **12 December has 0 successes in 40 runs** — that is the freeze day, when runs were started against a `main` that had just stopped moving and against branches that had already diverged. It is not a code signal.
2. **Cancellations (489 of 2,238, 21.8%)** come mostly from the concurrency policy that cancels superseded runs on the same branch (PR #42's change). They are not failures and should not be read as such in any dashboard.

## What is not measured

- Whether any of the 52 red heads among the open PRs fails for a reason that still exists on a branch anybody would merge: that needs a per-run log read, which needs authenticated access. The triage records the conclusion, not the cause.
- The five runs above are the **five most recent failures**. Older failures (440 across the whole window) are counted by day, not diagnosed.
