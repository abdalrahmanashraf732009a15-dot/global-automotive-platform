# PR landing evidence — what each PR does to the dataset gate, measured

Baseline: `main` = `8525b8b`. Method: fetch each PR head, check it out in its own worktree, run the gates that
`main`'s CI does not run. No merge was performed on any remote branch, no PR was touched, and every number below comes
from a command run in this environment on the SHA named.

## 1. The gate, per PR head (unmodified, exactly as the PR stands)

| PR  | Head      | `verify.py`                                                   | `invariants.py` | Verdict                                                            |
| --- | --------- | ------------------------------------------------------------- | --------------- | ------------------------------------------------------------------ |
| #53 | `5c207af` | **PASS — 1223 fields checked, 0 without provenance**          | PASS            | it fixes the gate                                                  |
| #51 | `d578d9e` | FAIL — `AssertionError: data/vehicles/chery/tiggo-7-pro.json` | PASS            | gate still red                                                     |
| #41 | `ed18c29` | FAIL — same assertion                                         | PASS            | gate still red                                                     |
| #42 | `24350a4` | FAIL — same assertion                                         | PASS            | gate still red (it is a CI change; it was never going to fix data) |
| #55 | `a46e4e1` | FAIL — same assertion                                         | PASS            | gate still red (it is a seed fix)                                  |

That table is the whole argument for the landing order in one screen: **only #53 makes `verify.py` pass**, and every
other open data PR leaves the gate exactly as red as `main` is today. It is not a preference between #40 and #53; #53 is
the only one of the two that a run of the gate can distinguish.

## 2. Does landing #53 first unblock the data PRs? Measured, yes

Merging #53 into each data PR locally (never pushed):

| Combination | Conflicts                              | `verify.py` after merge | `invariants.py` | `rowcounts.py --check` |
| ----------- | -------------------------------------- | ----------------------- | --------------- | ---------------------- |
| #51 + #53   | 1, **`data/export/dataset.xlsx` only** | **PASS — 1268 fields**  | PASS            | PASS                   |
| #41 + #53   | 1, **`data/export/dataset.xlsx` only** | **PASS — 1273 fields**  | PASS            | PASS                   |

The single conflict is the binary export, and it resolves deterministically rather than by hand: after taking either
side and running `python3 tools/dataset/export.py`, the tree is byte-reproducible — `git status --porcelain -- data
':!data/export/dataset.xlsx'` is empty and `verify.py` still passes. This is the "regenerate, do not merge" step the
baseline predicted, now demonstrated on both PRs.

### The exact recipe that works

1. Merge #53 into `main`.
2. For #51: merge it, keep either version of `data/export/dataset.xlsx`, run `python3 tools/dataset/export.py`, commit
   the regenerated export with the merge. Re-run `verify.py`, `invariants.py`, `rowcounts.py --check` — all three pass.
3. Same for #41, on top of #51 (not beside it): the two share the regenerated export, so the second merge will conflict
   in the same single binary file and resolves the same way.
4. #42 then rebases onto a `ci.yml` that has two dataset steps it does not know about (see §3).
5. #55 is clean and independent; land it whenever, ideally before #48's replay so the seed's CLI guard is the fixed one.

## 3. #42 specifically: the rebase is one hunk, not a rewrite

`#42`'s `ci.yml` is a wholesale rewrite (412 lines against 360 on `main`), it adds a `changes:` job for path filtering
and restructures the heavy jobs, and it does **not** contain the two dataset steps this sprint added
(`quality_selftest.py`, `quality.py`). Rebasing it means re-adding those two `run:` lines inside its `dataset` job —
about six lines of work, in a file that is otherwise entirely its own. It should not be merged before #53, because its
`changes:` filter would otherwise skip the dataset job on a docs-only change and the gate that now actually runs would
stop running.

## 4. #55 specifically: it adds the helper the seed tests were missing

`#55` is not only a one-line fix. It adds `packages/db/src/is-main.ts` (18 lines) and `packages/db/src/test-is-main.ts`
(37 lines) and switches `seed.ts` to use it, so the "was this file run directly" question becomes a tested function
instead of a string comparison. That is the right shape, and it is the piece the new seed suite in `test-seed.ts`
(`sprint/vision-data-quality`) exercises end to end by spawning the real CLI. Land #55 before the seed suite, or the
suite proves the old guard works by absolute path only.

## 5. What this evidence does not cover

- It does not run the API, database or browser jobs on any combination: those need services, and the only hosted
  evidence remains run `47712701999` on `925bb09` (8/8 PASS).
- It does not merge anything on a remote, and it did not test #53 against #41 without #51 in between, which is not a
  landing order anyone would use.
- The merges were performed in throwaway worktrees and discarded; nothing was pushed from them.
