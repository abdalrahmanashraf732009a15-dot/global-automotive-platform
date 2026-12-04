# K1 merge plan

Written before the first merge, as the Stage 04 order requires. Nothing below has been
merged yet at the time of writing.

## The chain

`main` is at `20643bf`. Eight pull requests are stacked on top of it:

| Order | PR  | Branch                  | Base today              | Head today |
| ----- | --- | ----------------------- | ----------------------- | ---------- |
| 1     | #13 | fix/stage-02-1          | main                    | 3781449    |
| 2     | #14 | feat/s03-j1-fonts-gates | fix/stage-02-1          | 14be748    |
| 3     | #15 | feat/s03-j2-ratelimit   | feat/s03-j1-fonts-gates | 101a9ba    |
| 4     | #16 | feat/s03-j3-db-types    | feat/s03-j2-ratelimit   | d047838    |
| 5     | #17 | feat/s03-j4-media       | feat/s03-j3-db-types    | 7f1adb8    |
| 6     | #18 | feat/s03-j5-admin       | feat/s03-j4-media       | 076b7bd    |
| 7     | #19 | feat/s03-j6-3d-harness  | feat/s03-j5-admin       | 4c83383    |
| 8     | #20 | feat/s03-j7-assurance   | feat/s03-j6-3d-harness  | c2faa2f    |

The order is the dependency order: each branch was cut from the one before it, so a
branch cannot merge before its parent.

## Method, per pull request

1. Rebase the branch onto `origin/main` as it stands after the previous merge. The rebase
   point is therefore always "main including everything merged so far", never the old
   parent branch.
2. Push the rebased branch with `--force-with-lease`, so the PR head becomes the rebased
   head.
3. Retarget the PR's base to `main` (`gh pr edit --base main`).
4. Wait for the CI run on that exact head. The head SHA in the report is the SHA the run
   was started for, checked with `gh api repos/.../actions/runs/<id>`.
5. Merge only if the run is green. Merge commit, not squash, so the merged head stays
   visible in history.
6. Record: PR number, pre-merge head, run id, run URL, merge commit SHA.

If a pull request cannot be green on its own after the rebase, it does not merge. It goes
back as a smaller change, and the chain stops there and is reported.

## Rollback, per merge

Every merge is reversible two ways, recorded before the merge happens:

- `git revert -m 1 <merge-commit>` on `main` undoes that merge and keeps later work
  intact. This is the default.
- If the merge is the last thing on `main` and nothing has landed after it,
  `git reset --hard <sha-before-merge>` and a force-push restores the previous state
  exactly. Used only when the revert itself conflicts.

The SHA of `main` before each merge is written into the K1 report, so either route can be
taken without guessing.

## Superseded pull requests

#9 to #12 (ci/pipeline, feat/web-foundation, feat/3d-spike, docs/stage-02-report) are
Stage 02 branches that were never merged. Their content is carried by #13, which is the
consolidated Stage 02 plus 02.1 fix round. Before any of them is closed, each one's file
changes are checked against the tree of #13; a branch that carries anything not present
there is reported rather than closed.

#21 (feat/s03-product-fixes-rtl-badge) is not part of this chain. It sits on top of #20
and carries the RTL and badge fixes the owner asked for. It is left open and reported;
K1 merges the eight.

## Tag

After the eighth merge: annotated tag `v0.2.0` on the final `main`, with a changelog entry
naming each merged pull request, its merged head SHA and its CI run.
