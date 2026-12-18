# WP52 — Dependency vulnerabilities: update and evidence

Date: 2026-12-16
Branch: `feat/m2-wp52-deps-update`, cut from `feat/vision-phase-a` at `612812c3aa171d3e6465d0ae778e7c24c87c89a4`.
PR base: `feat/vision-phase-a`. `main` is not touched.

Scope: `pnpm audit --prod` on the production dependency graph, fix what a non-major version change clears, and record what it does not.

## Before

`pnpm audit --prod --json` on `612812c3` (lockfile as committed):

| Severity | Count |
| -------- | ----- |
| Critical | 0     |
| High     | 2     |
| Moderate | 6     |
| Low      | 0     |

8 advisories in 3 packages, 328 production dependencies.

| Package   | Installed | Severity | Advisory                      | Vulnerable range | Patched  |
| --------- | --------- | -------- | ----------------------------- | ---------------- | -------- |
| postcss   | 8.4.31    | high     | GHSA-6g55-p6wh-862q (1124252) | <=8.5.11         | >=8.5.12 |
| postcss   | 8.4.31    | high     | GHSA-r28c-9q8g-f849 (1139510) | <=8.5.17         | >=8.5.18 |
| postcss   | 8.4.31    | moderate | GHSA-qx2v-qp2m-jg93 (1117015) | <8.5.10          | >=8.5.10 |
| postcss   | 8.4.31    | moderate | GHSA-fxqj-rqcc-2cmp (1130709) | <=8.5.22         | >=8.5.23 |
| glob      | 11.1.0    | moderate | GHSA-3g3m-2fjr-6pw4 (1250742) | >=9.0.0 <13.0.7  | >=13.0.7 |
| glob      | 11.1.0    | moderate | GHSA-c6wh-w8c3-cv3g (1251594) | <=14.0.5         | >=14.0.6 |
| minimatch | 10.2.6    | moderate | GHSA-g3hv-75wg-m249 (1244623) | >=7.0.0 <11.0.1  | >=11.0.1 |
| minimatch | 10.2.6    | moderate | GHSA-c859-jr93-m5j4 (1251034) | >=7.4.0 <=11.0.7 | >=11.0.8 |

Dependency paths, from the audit findings:

- `apps/web > next > postcss` (postcss is a production dependency of Next.js)
- `packages/db > node-pg-migrate > glob > minimatch`

## Updated

| Package | Old    | New    | Advisory cleared                                                                   |
| ------- | ------ | ------ | ---------------------------------------------------------------------------------- |
| postcss | 8.4.31 | 8.5.23 | GHSA-6g55-p6wh-862q, GHSA-r28c-9q8g-f849, GHSA-qx2v-qp2m-jg93, GHSA-fxqj-rqcc-2cmp |

One change in the tree: a `pnpm.overrides` entry in the root `package.json`, plus the lockfile.

```json
"pnpm": {
  "overrides": {
    "next>postcss": "8.5.23"
  }
}
```

The override is scoped to `next>postcss`, so the other postcss in the tree (8.5.34, pulled by vite for Storybook) is left alone.

### Why an override and not a Next.js bump

Every published `next` 15.5.x pins `postcss` to the exact version `8.4.31` (checked on the registry from 15.5.16 through 15.5.31, the newest 15.5.x). A patched postcss only arrives with `next` 16.x, which depends on `postcss` 8.5.23. Bumping the framework a major version to move a build-time CSS dependency is the kind of change the order rules out, so the fix is the smallest one that clears the advisories: pin the transitive postcss.

8.5.23 is the smallest version that clears all four: the last advisory (GHSA-fxqj-rqcc-2cmp) needs `>=8.5.23`. It is also the exact version `next` 16 ships, which is the strongest compatibility signal available for it.

## After

`pnpm audit --prod --json` on this branch:

| Severity | Before | After |
| -------- | ------ | ----- |
| Critical | 0      | 0     |
| High     | 2      | 0     |
| Moderate | 6      | 4     |
| Low      | 0      | 0     |

4 advisories remain, all moderate, all in one path.

| Package   | Installed | Severity | Advisory                      | Why it is still here     |
| --------- | --------- | -------- | ----------------------------- | ------------------------ |
| glob      | 11.1.0    | moderate | GHSA-3g3m-2fjr-6pw4 (1250742) | needs glob >=13.0.7      |
| glob      | 11.1.0    | moderate | GHSA-c6wh-w8c3-cv3g (1251594) | needs glob >=14.0.6      |
| minimatch | 10.2.6    | moderate | GHSA-g3hv-75wg-m249 (1244623) | needs minimatch >=11.0.1 |
| minimatch | 10.2.6    | moderate | GHSA-c859-jr93-m5j4 (1251034) | needs minimatch >=11.0.8 |

## Deliberately left un-updated: glob and minimatch

Both come from one place: `packages/db` depends on `node-pg-migrate` 8.0.4, which depends on `glob ~11.1.0`, which depends on `minimatch 10.x`.

There is no non-major fix. `glob` 11.1.0 is the newest 11.x and is vulnerable; the patches land in 13.0.7 and 14.0.6. `node-pg-migrate` 8.0.4 is the newest 8.x and still pins `glob ~11.1.0`; the next published line is 9.0.1 (major), which depends on `glob ~14.0.0` (resolves 14.0.9) and brings minimatch 11.x, clearing all four.

Two routes, both major bumps, so both are the owner's call rather than mine:

- **A. `node-pg-migrate` ^8.0.4 -> ^9.0.1.** One line in `packages/db/package.json`. Clears all four. Risk: it is the migration runner (`migrate:up`, `migrate:down`, `test:rollback`) and the CI Database job runs it in the postgres:16 container, so its CLI and its glob-based migration discovery need a full run before anyone relies on it.
- **B. Keep 8.0.4 and override `node-pg-migrate>glob` to 14.0.9.** Clears all four without touching the direct dependency, but it forces a major of glob underneath code written against glob 11, which is a worse bet than A: same runtime surface, less honest version metadata.

Nothing was changed for these. They are moderate, they are in the migration tool rather than in the served application (postcss was in the web build; glob/minimatch are only reached by `node-pg-migrate`), and the order is explicit that a major bump needed only to clear a vulnerability is not taken unilaterally.

## Breaking changes

- **In this repository's own code: none.** No direct dependency changed version. No import, API, type or script changed.
- **postcss 8.4.31 -> 8.5.23** is a minor release inside 8.x with no documented breaking changes. The one thing worth naming: `next` 15.5.x pins postcss exactly, so the override puts postcss outside the version Next.js declares. It is only used by Next's build-time CSS pipeline, and the evidence that it is compatible is the build and the full gate run below on this lockfile (all routes compile, Storybook build untouched by postcss).
- **Lockfile:** one package resolution changes (`postcss@8.4.31` -> `postcss@8.5.23` under the next snapshot). Nothing else in `pnpm-lock.yaml` moves.

## Verification

Environment: this machine has no Docker, so the API tests ran against a local PostgreSQL 16.16 server on `127.0.0.1:5432` (same major version as the CI Database job's `postgres:16` container), with `DATABASE_URL=postgresql://gap:***@localhost:5432/gap_dev`.

| Command             | Result                                                                                |
| ------------------- | ------------------------------------------------------------------------------------- |
| `pnpm install`      | exit 0. Lockfile updated: `overrides: next>postcss: 8.5.23`, postcss 8.4.31 -> 8.5.23 |
| `pnpm verify`       | exit 0 (full chain, run as one command)                                               |
| `pnpm build`        | exit 0 (`apps/api` tsc + `apps/web` `next build` 15.5.29, every route compiled)       |
| `pnpm audit --prod` | 0 high, 4 moderate, 0 low, 0 critical                                                 |

`pnpm verify` detail, from the run on this branch:

| Step                                               | Result                                                                                               |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `pnpm lint` (eslint)                               | pass, no findings                                                                                    |
| `pnpm format:check` (prettier)                     | pass, all files match                                                                                |
| `pnpm typecheck` (5 packages + 9 script tsconfigs) | pass                                                                                                 |
| API tests, jest with coverage gate (80%)           | 42 suites, 413 passed, 1 skipped; statements 95.53%, branches 83.23%, functions 93.15%, lines 96.39% |
| `test:ingestion`                                   | 48 passed, 0 failed                                                                                  |
| `test:images`                                      | 35 passed, 0 failed                                                                                  |
| `test:company`                                     | 60 passed, 0 failed                                                                                  |
| `test:backup`                                      | 31 passed, 0 failed                                                                                  |
| `test:translation`                                 | 12 passed, 0 failed                                                                                  |
| `test:parts`                                       | 19 passed, 0 failed                                                                                  |
| `test:centers`                                     | 11 passed, 0 failed                                                                                  |
| `check:contrast`                                   | pass, 25 pairings                                                                                    |
| `check:licenses`                                   | pass, 233 asset files / 238 paths / 36 records                                                       |
| `check:legal`                                      | pass, 4 documents x 2 languages                                                                      |

Reproduce the audit:

```bash
pnpm install --frozen-lockfile
pnpm audit --prod --json | jq '.metadata.vulnerabilities'
```

## What this leaves for a decision

1. glob/minimatch: pick A or B above, or accept the four moderates until the migration runner is upgraded for another reason.
