# K1 merge plan and record

> **خلاصة عربية:** خطة وسجل دمج K1: ترتيب الثمانية PRs بدمج merge commit، وطريقة كل PR، ومعالجة التعارضات، والتراجع، والمخاطر المعروفة.

Status: NOT APPROVED. Stage acceptance is the owner's alone. This file was first written
before the first merge. It is updated here with facts that were already reported. Anything
not proven is marked UNVERIFIED.

## The chain as it was merged

`main` was at `20643bf` before the first merge. Eight pull requests were merged, in this
order, each as a merge commit (not squash). Main is now `e1777ddb8906957bd7569b575bb2028144e85562`
(after #20). Heads are the second parent of each merge commit. Runs were attempt 1, every
job success, on that exact head.

| Order | PR  | Branch                  | Head merged                              | CI run      | Merge commit                             |
| ----- | --- | ----------------------- | ---------------------------------------- | ----------- | ---------------------------------------- |
| 1     | #13 | fix/stage-02-1          | 37814498a3b6e54c1e64250a0b94d2482e4755a4 | 47179551243 | b6ac8a7fe1ad5041bdb3bcee312e789399f3e474 |
| 2     | #14 | feat/s03-j1-fonts-gates | 02ea85b1066c292f2de77502396e30e88f8616aa | 47322204585 | 5e519bada4b20f71e9caf32dfef68d0bbd472757 |
| 3     | #15 | feat/s03-j2-ratelimit   | 4955860558436d8c972f851f5ffc0d76e34ec9aa | 47323722024 | 1401140a81506e6f28e4541a5ab633a5f8c28291 |
| 4     | #16 | feat/s03-j3-db-types    | 50430b842fd5b77e388a96cfd466a161034090da | 47328548369 | 809c4c1bc98b1f7efc10285c9bd984db5e62bcb3 |
| 5     | #17 | feat/s03-j4-media       | da0533ac1349e863d1b53263a55fb7a40fab9c56 | 47330126433 | 1078522c92c01c604aae7dc2974f6769f3c62dfe |
| 6     | #18 | feat/s03-j5-admin       | 92f95ce10cb09ef8c70dea8432783eee0704c678 | 47331617841 | 94f16f9b1bd1c0c55c68359f9e809e78c0687123 |
| 7     | #19 | feat/s03-j6-3d-harness  | 66bbc7bf7be8e04586a5ce6ea819f2fb56367df7 | 47332222355 | 27fd15d2a845c85e28e2285de8248647ced9b635 |
| 8     | #20 | feat/s03-j7-assurance   | 9f04b5078f25947fc69c2e5c626166a488cedd46 | 47333045455 | e1777ddb8906957bd7569b575bb2028144e85562 |

Run URL: `https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/actions/runs/<id>`.

The original plan listed the pre-rebase heads. Those were replaced by the rebased heads in
the table above. A run on an old head did not count.

## Method used, per pull request

1. Rebase the branch onto `origin/main` as it stood after the previous merge
   (`git rebase --onto origin/main <old parent head>`).
2. Push the rebased branch to its own branch with `--force-with-lease` pinned to the old
   head. Main was never force-pushed.
3. Retarget the PR base to `main` through the REST API.
4. Wait for the CI run on that exact head. The run head SHA was checked against the PR head.
5. Merge only if every job was green, as a merge commit, conditional on the head SHA, after
   confirming main and the PR head were unchanged.
6. Record PR, old head, new head, run id and URL, merge SHA and both parents.

## Conflict handling

The only conflicts were in `apps/web/tsconfig.tsbuildinfo`, a tracked generated file. The
owner approved taking main's version of that one file only. Any other conflict meant stop.
Which PRs hit that conflict: see the per-PR rebase records. UNVERIFIED in this file.

## Rollback, per merge

- `git revert -m 1 <merge-commit>` on `main` undoes a merge and keeps later work. This is
  the default.
- `git reset --hard <sha-before-merge>` plus a force-push restores the exact earlier state.
  Only if the revert conflicts, and only with the owner's approval.

The merge commits and their first parents are in the table and in `git log --first-parent`.

## Known risks (facts already reported)

- Lighthouse `/ar` performance is flaky. Run 47187301252 failed with a median of 0.890
  against a 0.9 threshold. Later runs on the merged heads passed. Cause: UNVERIFIED.
- The database types drift check is PROVEN to fail on a hand edit. Experiment: draft PR
  #23 (closed, branch deleted, never merged), one hand-edited line in
  `packages/db/src/generated/db-types.ts`. Run 47334708675 failed at the step
  `Run git diff --exit-code packages/db/src/generated/db-types.ts`. Main stayed at
  `e1777ddb8906957bd7569b575bb2028144e85562`.

## Superseded pull requests

#9 to #12 (ci/pipeline, feat/web-foundation, feat/3d-spike, docs/stage-02-report) are still
open and untouched. Whether their content is carried by #13 is UNVERIFIED: their file
changes have not been compared with #13. None is closed without the owner's approval.

## #21 and #22

#21 (feat/s03-product-fixes-rtl-badge) was rebased onto main `e1777ddb`, with no conflict.
Old head `731b1e692e9db1be01da6c8f4911673561beec44`, new head
`8a85aec7881acff8c8ad7bd32969243a16b6b935`, run 47334795274 green. It sits on main, not on
#20. #21 was then merged as a merge commit `4966507d5f807e4d5dbb2c317e5cbbf8577de755`
(parents `e1777ddb8906957bd7569b575bb2028144e85562` and `8a85aec7881acff8c8ad7bd32969243a16b6b935`).
#22 is this document and was not merged when this file was written.

## Tag

No tag exists. `v0.2.0` is created only when the owner says so.
