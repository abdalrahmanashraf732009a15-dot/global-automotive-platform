# WP8 data CI evidence

Raw log of the first successful run of `.github/workflows/data-ci.yml`.

- Workflow run: 49113936070 — https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/actions/runs/49113936070
- Event: `pull_request`, PR #190, head sha `42983ddee402e28e9679e4ea26f7776708c92ed0`
- Job: `validate` (ubuntu-latest, postgres:16 service), 2026-12-13T13:13:20Z to 13:14:06Z
- Result: success, all eleven steps green

`data-ci-run-49113936070.log` is that job's log exactly as GitHub serves it in the run's log
archive, unedited: pnpm install, `db:migrate:deploy`, `db:seed`, WP2's ingestion
(`ingest-nhtsa.ts`, 323 models created from the live NHTSA vPIC API), WP2's own data validation
(`ALL PASSED (27/27 checks)`), and the WP8 gate (`ALL PASSED (3 checks)`).

The run before it, 49113719974 on sha `edcac1b`, failed at the ingestion step with
`ERR_PNPM_RECURSIVE_EXEC_FIRST_FAIL Command "tsx" not found`: `tsx` was only a devDependency of
`@gap/db`, so `pnpm exec` at the repo root could not resolve it. Commit `42983dd` adds `tsx` as a
root devDependency, resolved to the version already in `pnpm-lock.yaml`, and that is what made
this run green.
