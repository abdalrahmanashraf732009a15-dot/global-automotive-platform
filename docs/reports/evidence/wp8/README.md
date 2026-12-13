# WP8 data CI evidence

Raw logs of two successful runs of `.github/workflows/data-ci.yml`. Both are the job log exactly
as GitHub serves it in the run's log archive, unedited.

## Run 49172649177 — the current head

- Workflow run: 49172649177 — https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/actions/runs/49172649177
- Event: `pull_request`, PR #190, head sha `5f900821f379050ca16492165181c026a8a102e7`
- Base: `feat/vision-phase-a` at `1fc7671`, the merge that brought WP2 in
- Job: `validate` (ubuntu-latest, postgres:16 service), 2026-12-13T22:28:51Z to 22:29:38Z
- Result: success, all eleven steps green
- Log: `data-ci-run-49172649177.log`

This is the run that proves the workflow exercises the merged WP2 code: migrations 0001 to 0012,
the seed, WP2's ingestion (`ingest-nhtsa.ts`, 339 rows created and 7 skipped from the live NHTSA
vPIC API, run manifest written to `data/ingestion-manifests/`), WP2's data validation
(`ALL PASSED (14/14 checks)`), and the WP8 gate (`ALL PASSED (3 checks)`).

## Run 49113936070 — before WP2 was merged

- Workflow run: 49113936070 — https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/actions/runs/49113936070
- Event: `pull_request`, PR #190, head sha `42983ddee402e28e9679e4ea26f7776708c92ed0`
- Job: `validate`, 2026-12-13T13:13:20Z to 13:14:06Z, success
- Log: `data-ci-run-49113936070.log`

That sha was the branch tip before this branch was rebased onto `feat/vision-phase-a` once WP2
merged, so it is no longer on the branch; the rebase dropped the copy of `scripts/ingestion` the
branch carried and took WP2's merged version instead. The run is kept because it is the one that
proved the `tsx` fix: the run before it, 49113719974, failed at the ingestion step with
`ERR_PNPM_RECURSIVE_EXEC_FIRST_FAIL Command "tsx" not found`, because `tsx` was only a
devDependency of `@gap/db` and `pnpm exec` at the repo root could not resolve it. The commit that
follows adds `tsx` as a root devDependency, resolved to the version already in `pnpm-lock.yaml`,
and every run since has been green.
