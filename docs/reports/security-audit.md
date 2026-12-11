# Security audit

Phase 7 of the VISION stabilisation programme: secrets, production dependencies and
the example environment file. Everything below is the output of
`node scripts/audit-security.ts` on the commit named here. No secret value appears in
this report: a finding carries its path, its line and the length of the match only.

## What was run

| Item                  | Value                                      |
| --------------------- | ------------------------------------------ |
| Branch                | `chore/security`                           |
| Commit                | `e56933929f421efb0223c3a059d59837190a3f3e` |
| Commit date           | 2026-12-10T16:02:15+02:00                  |
| Node                  | v22.23.5                                   |
| pnpm                  | 10.9.0                                     |
| Tracked files scanned | 529                                        |
| Tracked files skipped | 263 binary, 7 over 2 MB, 0 unreadable      |
| Commits scanned       | 1078                                       |
| Dependency audit      | pnpm audit --prod --json                   |

## Tools

- gitleaks: **not installed** on the audit machine, so it did not run.
- trufflehog: **not installed** on the audit machine, so it did not run.
- scanner used: the built-in one in `scripts/audit-security.ts`, no dependencies,
  11 rules over the tracked files and over every line added anywhere in the
  history. It is narrower than gitleaks: it knows a fixed set of key shapes and one
  entropy rule, so a secret that matches none of them is invisible to it. Install
  gitleaks and run it as well before launch.

## Secrets in the working tree

Scanned 529 tracked files with 11 rules. 0 unaccepted finding(s): 0 critical, 0 high, 0 moderate, 0 low, 0 info. 14 accepted: 0 critical, 0 high, 0 moderate, 14 low, 0 info.

No unaccepted finding in the working tree.

## Secrets in the history

Every line added in 1078 commit(s) across all branches was scanned (complete). 0 unaccepted added line(s): 0 critical, 0 high, 0 moderate, 0 low, 0 info. 47 accepted: 0 critical, 3 high, 0 moderate, 44 low, 0 info.

No unaccepted finding in the history.

## Accepted findings

These hits are real matches that an allowance covers. Each line says where it was
found and why it is not a leaked credential; delete the allowance in
`scripts/audit-security.ts` to turn one back into a finding.

| Severity | Rule              | Where                                                              | Why it is accepted                                                                  |
| -------- | ----------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| low      | credential-in-url | `.env.example` line 29                                             | throwaway password for the local database docker-compose starts                     |
| low      | credential-in-url | `.github/workflows/ci.yml` line 100                                | credentials of the ephemeral Postgres service container inside the CI job           |
| low      | credential-in-url | `.github/workflows/ci.yml` line 139                                | credentials of the ephemeral Postgres service container inside the CI job           |
| low      | credential-in-url | `.github/workflows/ci.yml` line 163                                | credentials of the ephemeral Postgres service container inside the CI job           |
| low      | credential-in-url | `.github/workflows/ci.yml` line 212                                | credentials of the ephemeral Postgres service container inside the CI job           |
| low      | credential-in-url | `.github/workflows/ci.yml` line 295                                | credentials of the ephemeral Postgres service container inside the CI job           |
| low      | credential-in-url | `.github/workflows/ci.yml` line 393                                | credentials of the ephemeral Postgres service container inside the CI job           |
| low      | credential-in-url | `.github/workflows/ci.yml` line 397                                | credentials of the ephemeral Postgres service container inside the CI job           |
| low      | credential-in-url | `apps/api/src/config/env.ts` line 53                               | development fallback when DATABASE_URL is unset, local database only                |
| low      | credential-in-url | `apps/api/test/unit.spec.ts` line 46                               | a spec asserts the development fallback URL the API uses when DATABASE_URL is unset |
| low      | credential-in-url | `docs/reports/VISION-REVIEW.md` line 42                            | a documented command against the local verification database                        |
| low      | credential-in-url | `packages/db/src/env.ts` line 7                                    | development fallback when DATABASE_URL is unset, local database only                |
| low      | credential-in-url | `packages/db/src/gen-types.ts` line 14                             | development fallback when DATABASE_URL is unset, local database only                |
| low      | credential-in-url | `scripts/dev-db.mjs` line 15                                       | a documented command against the local verification database                        |
| low      | credential-in-url | `.env.example` (3 line(s), history)                                | throwaway password for the local database docker-compose starts                     |
| low      | credential-in-url | `.github/workflows/ci.yml` (21 line(s), history)                   | credentials of the ephemeral Postgres service container inside the CI job           |
| low      | credential-in-url | `.github/workflows/lighthouse-old-vs-new.yml` (1 line(s), history) | credentials of the ephemeral Postgres service container inside the CI job           |
| low      | credential-in-url | `apps/api/src/config/env.ts` (4 line(s), history)                  | development fallback when DATABASE_URL is unset, local database only                |
| high     | secret-assignment | `apps/api/test/contract.spec.ts` (2 line(s), history)              | literal password a spec sends to the login route, not a credential for anything     |
| high     | secret-assignment | `apps/api/test/registration-closed.spec.ts` (1 line(s), history)   | literal password a spec sends to the login route, not a credential for anything     |
| low      | credential-in-url | `apps/api/test/unit.spec.ts` (1 line(s), history)                  | a spec asserts the development fallback URL the API uses when DATABASE_URL is unset |
| low      | credential-in-url | `docs/handbook/02-local-run.md` (3 line(s), history)               | a documented command against the local verification database                        |
| low      | credential-in-url | `docs/handbook/03-environment.md` (1 line(s), history)             | a documented command against the local verification database                        |
| low      | credential-in-url | `docs/reports/VISION-REVIEW.md` (1 line(s), history)               | a documented command against the local verification database                        |
| low      | credential-in-url | `packages/db/src/env.ts` (4 line(s), history)                      | development fallback when DATABASE_URL is unset, local database only                |
| low      | credential-in-url | `packages/db/src/gen-types.ts` (3 line(s), history)                | development fallback when DATABASE_URL is unset, local database only                |
| low      | credential-in-url | `packages/db/src/test-seed-entry.ts` (1 line(s), history)          | development fallback when DATABASE_URL is unset, local database only                |
| low      | credential-in-url | `scripts/dev-db.mjs` (1 line(s), history)                          | a documented command against the local verification database                        |

## Production dependencies

`pnpm audit --prod --json` read 320 production dependencies and reported 8 advisory(ies): 0 critical, 2 high, 6 moderate, 0 low.

| Severity | Package   | Vulnerable         | Patched    | Advisory                                          | Paths                                         |
| -------- | --------- | ------------------ | ---------- | ------------------------------------------------- | --------------------------------------------- |
| high     | postcss   | `<=8.5.11`         | `>=8.5.12` | https://github.com/advisories/GHSA-6g55-p6wh-862q | `apps__web>next>postcss`                      |
| high     | postcss   | `<=8.5.17`         | `>=8.5.18` | https://github.com/advisories/GHSA-r28c-9q8g-f849 | `apps__web>next>postcss`                      |
| moderate | postcss   | `<8.5.10`          | `>=8.5.10` | https://github.com/advisories/GHSA-qx2v-qp2m-jg93 | `apps__web>next>postcss`                      |
| moderate | postcss   | `<=8.5.22`         | `>=8.5.23` | https://github.com/advisories/GHSA-fxqj-rqcc-2cmp | `apps__web>next>postcss`                      |
| moderate | minimatch | `>=7.0.0 <11.0.1`  | `>=11.0.1` | https://github.com/advisories/GHSA-g3hv-75wg-m249 | `packages__db>node-pg-migrate>glob>minimatch` |
| moderate | glob      | `>=9.0.0 <13.0.7`  | `>=13.0.7` | https://github.com/advisories/GHSA-3g3m-2fjr-6pw4 | `packages__db>node-pg-migrate>glob`           |
| moderate | minimatch | `>=7.4.0 <=11.0.7` | `>=11.0.8` | https://github.com/advisories/GHSA-c859-jr93-m5j4 | `packages__db>node-pg-migrate>glob>minimatch` |
| moderate | glob      | `<=14.0.5`         | `>=14.0.6` | https://github.com/advisories/GHSA-c6wh-w8c3-cv3g | `packages__db>node-pg-migrate>glob`           |

## The example environment file

| Check                               | Result                                                                                                                                                 |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `.env.example` exists               | yes                                                                                                                                                    |
| tracked by git                      | yes                                                                                                                                                    |
| names declared                      | `NODE_ENV`, `API_PORT`, `WEB_ORIGIN`, `DATABASE_URL`, `REDIS_URL`, `JWT_ACCESS_SECRET`, `COOKIE_SECURE`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SITE_URL` |
| required names missing              | none                                                                                                                                                   |
| values that look like a real secret | none                                                                                                                                                   |
| tracked `.env` files                | none                                                                                                                                                   |

The file holds placeholders only. `DATABASE_URL` carries the throwaway password that
`docker-compose.yml` starts and that the API falls back to, so `cp .env.example .env`
connects to the local database unchanged; it is not a credential for any reachable
database. `JWT_ACCESS_SECRET` keeps the `change-me` prefix on purpose: the API
refuses to boot until it is replaced with a random value.

## Summary

| Class                             | Critical | High | Moderate | Low |
| --------------------------------- | -------- | ---- | -------- | --- |
| Secrets, working tree, unaccepted | 0        | 0    | 0        | 0   |
| Secrets, history, unaccepted      | 0        | 0    | 0        | 0   |
| Secrets, accepted by path         | 0        | 3    | 0        | 58  |
| Production dependencies           | 0        | 2    | 6        | 0   |

No unaccepted secret, current or historical, matches a rule. The accepted rows above
are local-only database passwords and test fixtures, each with its path.

### Blocker: serious dependency advisories

2 advisory(ies) are rated high: postcss (`<=8.5.11`), postcss (`<=8.5.17`).
They are transitive, so removing them means a `pnpm.overrides` entry
for the package or a bump of the parent. Either changes the dependency graph of the
release branch and needs a build to verify, which is the owner's decision, not a
side effect of an audit. The fix shape, so it can be applied in one commit:

- `postcss`: needs >=8.5.12 and >=8.5.18.

Exploitability in this repository: these packages run at build time on CSS and glob
patterns the repository owns, not on input from a visitor. That lowers the practical
risk; it does not remove the advisory.

## Not covered here

- Product code: this phase reads no application source and changes none. The API
  surface audit is `docs/reports/SECURITY-SURFACE-NOTES.md`.
- Licence and image provenance: `docs/reports/ASSET-RIGHTS-AUDIT.md`.
- CI: `pnpm audit --prod` runs there with `continue-on-error: true`, so a new advisory
  never fails a build. Making it blocking belongs to the CI-hardening phase.
- A scanner wider than this one: gitleaks and trufflehog were not on the audit
  machine, so the rules above are the whole net.

## Result

PASS: no unaccepted secret in the tree or the history, and `.env.example` is
present, tracked and free of real values.
