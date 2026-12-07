# Phase 6 — CI reliability audit

Baseline: `main` = `8525b8b`. Source read: `.github/workflows/ci.yml` (the only workflow in the repo).
Live evidence: run `47705093657` on `8525b8b` (8/8 green), runs `47708505990` and `47708801629` on this sprint's
branch, plus the two cancellations observed tonight.

## What the workflow does, measured

8 jobs, all `ubuntu-24.04`, all started within one second of each other, no `needs:` between them. Wall clock on the
green run: **4m40s**, because everything runs in parallel.

| Job                                                                                    | Duration | Runner-minutes |
| -------------------------------------------------------------------------------------- | -------- | -------------- |
| Lint, format, types                                                                    | 34 s     | 0.6            |
| Web build + Storybook                                                                  | 57 s     | 1.0            |
| Database (migrations, 76 constraint tests, rollback, seed, backup/restore, type drift) | 64 s     | 1.1            |
| Dataset invariants                                                                     | 31 s     | 0.5            |
| Admin console e2e (Playwright, Chromium + WebKit, axe, screenshots)                    | 4 m 36 s | 4.6            |
| axe + Lighthouse (median of 3)                                                         | 4 m 31 s | 4.5            |
| API tests (80 % coverage gate)                                                         | 63 s     | 1.1            |
| docker compose (postgres + redis, migrations, seed)                                    | 40 s     | 0.7            |

**~14 runner-minutes per push.** That number is the one that matters to this project: the owner's Dec 4 CI outage was
the private-repo allowance running out, and at 14 minutes a push the free 2 000 minutes/month is roughly 140 pushes a
month, or about 30 pushes a week once the long jobs are counted. Anything that makes CI cheaper without weakening a
gate is worth more here than it would be on a normal repo.

## Findings

### C1 — `cancel-in-progress: true` destroys the only jobs that matter on an active branch (severity: high)

`concurrency: { group: ci-${{ github.ref }}, cancel-in-progress: true }`. The two jobs that take 4.5 minutes are the
two that get cancelled. Observed twice tonight: push `b8ec925` started run `47708505990`, my next push cancelled it;
push `946b6c8` started `47708801629`, which reached 6 green jobs and was then cancelled by the next push. Neither run
ever produced an e2e, axe or Lighthouse result.

So on any branch pushed twice inside five minutes, the answer to "did the admin console pass?" is _the run that would
have told you was cancelled_, and GitHub shows that as a grey `cancelled`, not a red `failure`. A reviewer can read a
cancelled run as "fine, it was superseded" when in fact the heavy gates never ran on the final SHA.

Fix shape, in order of preference: (a) give the two heavy jobs their own `concurrency` block with
`cancel-in-progress: false`, so a new push cancels the cheap jobs and lets the browser jobs finish on the SHA they
started on; (b) cancel only on `pull_request` and let `push` runs to `main` finish; (c) at minimum, document that a
green run on an active branch is a green run on _some_ SHA, not on HEAD.

### C2 — no `timeout-minutes` on any job (severity: medium)

The default is 360 minutes. A hung `playwright install --with-deps` or a Lighthouse run stuck on a mobile emulation
retry holds a runner for up to six hours, and while it holds the ref's concurrency group, the next push cancels it —
so the cost is hidden but real, and the failure mode is "grey, forever". `timeout-minutes: 20` on the two browser jobs
and `10` on the rest costs nothing and converts a hang into a red job with logs.

### C3 — the same six-step environment block is copy-pasted in three jobs (severity: medium, cost)

`web-build`, `a11y-lighthouse` and `admin-e2e` each run, identically: postgres service, checkout, pnpm setup, node
setup with pnpm cache, `pnpm install --frozen-lockfile`, `pnpm db:migrate:deploy`, `pnpm db:seed`,
`pnpm --filter @gap/api build`, start API and poll `/health`, `pnpm --filter @gap/web build`, start web and poll
`/ar`. Roughly three minutes of duplicated work, three times over, and three independent chances for the same flake.

This is the concrete thing #42 (`ci/cost`) should attack: not caching, but one build job that publishes `.next`,
`dist` and `storybook-static` as artifacts and three consumers that download them. That would take the suite from
~14 to ~9 runner-minutes and remove two of the three "web did not start" failure modes.

### C4 — `pnpm audit --prod` can never fail, twice over (severity: low, honesty)

`continue-on-error: true` **and** `|| true`. Either one alone hides the exit code; together, the step is green even if
the command crashes. A dependency advisory will never surface. If the intent is advisory-only, run it without
`continue-on-error` and read the log; if the intent is enforcement, drop both and set a threshold.

### C5 — green CI is a statement about the steps in the file, not about the data (severity: high, already established)

`dataset` runs `validate.py`, `invariants.py`, `rowcounts.py`, `dedupe.py` and the export-drift check. It does not run
`verify.py`, which fails on `main` for 75 of 76 rows (phase 1). The job is green; the dataset does not pass its own
integrity check. Phase 3's `quality.py` is wired in on `sprint/vision-data-quality` and passes there (0 errors,
10 review items), which is the smallest honest fix available without touching #53's semantics.

### C6 — the seed's CLI path is never executed in CI (severity: medium, cross-reference)

`database` runs `pnpm --filter @gap/db test:seed`, and `test-seed.ts` calls `seed(url)` as a function. Nothing in CI
runs `tsx src/seed.ts` or `node dist/seed.js`, so the `import.meta.url === file://${process.argv[1]}` guard is
untested — and #55 exists precisely because that guard is wrong. The `compose` job does run `pnpm db:seed`, which goes
through `tsx src/seed.ts`; that is the one place the CLI path is exercised, and it is exercised for the _compose_
database, not for the tested one. A broken guard would show up there as "seed succeeded, 0 rows" only if something
counted the rows afterwards. Nothing does.

### C7 — `main` is not in the push trigger for most changes (severity: informational)

`on.push.branches: [main, fix/stage-02-1]` plus `pull_request:`. Merges to `main` do trigger a run, which is how the
merge-commit green run `47705093657` exists. Worth keeping: it is the only proof that the merged tree is green, as
opposed to the PR head.

## Recommendation order

1. C1 — heavy jobs must not be cancellable by a doc-only push. One `concurrency` block per heavy job.
2. C2 — `timeout-minutes` everywhere. One line each.
3. C3 — one build, three consumers. This is #42's real content.
4. C5 — the dataset job must run the gate that can fail. Done on the sprint branch; belongs on `main` after #53.
5. C4, C6 — small, but each one is a gate that looks like a gate and is not.
