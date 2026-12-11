# Dependency security audit, 2026-12-04

> **خلاصة عربية:** تدقيق أمني للتبعيات في 2026-12-04: الثغرات قبل التغيير وبعده، وما تغيّر ولماذا، والثغرات المتبقية والمخاطر المقبولة.

Source: `pnpm audit --json` run in this repository on 2026-12-04. Raw output is in the CI logs and was attached to the report. Every row below comes from that output. Advisory text is at `https://github.com/advisories/<GHSA id>`.

## Result

|                       | Critical | High | Moderate | Low | Advisories |
| --------------------- | -------- | ---- | -------- | --- | ---------- |
| Before (main 0d0e84a) | 0        | 9    | 27       | 1   | 33         |
| After this change     | 0        | 2    | 9        | 0   | 8          |

## What changed

| Package                          | From    | To      | Fixes                                                                                               | Why it was safe to change                                                                                                   |
| -------------------------------- | ------- | ------- | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `vite` (packages/ui, dev)        | ^5.4.0  | ^6.4.4  | 1 high, 6 moderate, 1 low, plus the `esbuild` advisory                                              | Storybook 8.6 declares vite 6 as supported. Storybook build runs in CI.                                                     |
| `lighthouse` (apps/web, dev)     | ^12.2.0 | ^13.7.0 | `basic-ftp`, `zod`, `@opentelemetry/*` chain                                                        | Same CLI and config. Lighthouse CI job runs on the PR. Needs Node 22.19 or newer, CI uses Node 22.                          |
| `puppeteer-core` (apps/web, dev) | ^23.0.0 | ^26.0.0 | `extract-zip` (2 high, no patched release of extract-zip exists; the new version no longer uses it) | Used only by `axe.mjs` and the measure scripts. axe job runs on the PR.                                                     |
| `next-intl` (apps/web)           | ^3.26.0 | ^4.9.2  | 2 moderate (3.x has no patched release)                                                             | Typecheck, lint and web build passed locally. e2e runs in CI on the PR.                                                     |
| `node-pg-migrate` (packages/db)  | ^7.9.0  | ^8.0.4  | `glob` high (needs >=11.1.0)                                                                        | Migrations are unchanged. The Database CI job runs all migrations, 51 constraint tests, rollback and seed on PostgreSQL 16. |

No `overrides` or `resolutions` were added. No database file was edited.

## Fixed advisories

| Severity | Package                                 | Advisory            | Installed       | Vulnerable       | Patched  | Path                                                                                                   |
| -------- | --------------------------------------- | ------------------- | --------------- | ---------------- | -------- | ------------------------------------------------------------------------------------------------------ |
| high     | basic-ftp                               | GHSA-c475-qrg2-pj4r | 5.3.1           | <=6.2.0          | >=6.2.1  | `apps/web>lighthouse>puppeteer-core>@puppeteer/browsers>proxy-agent>pac-proxy-agent>get-uri>basic-ftp` |
| high     | extract-zip                             | GHSA-7pqw-9j4j-h8q3 | 2.0.1           | <=2.0.1          | <0.0.0   | `apps/web>lighthouse>puppeteer-core>@puppeteer/browsers>extract-zip`                                   |
| high     | extract-zip                             | GHSA-jmr9-qjv8-65gv | 2.0.1           | <=2.0.1          | <0.0.0   | `apps/web>lighthouse>puppeteer-core>@puppeteer/browsers>extract-zip`                                   |
| high     | glob                                    | GHSA-5j98-mcp5-4vw2 | 11.0.3          | >=11.0.0 <11.1.0 | >=11.1.0 | `packages/db>node-pg-migrate>glob`                                                                     |
| high     | vite                                    | GHSA-587h-7wmj-h5pm | 5.4.21          | <=6.4.3          | >=6.4.4  | `packages/ui>vite`                                                                                     |
| high     | zod                                     | GHSA-mrhx-c7xc-m3w5 | 3.23.8, 3.25.76 | <4.6.6           | >=4.6.6  | `apps/web>lighthouse>puppeteer-core>chromium-bidi>zod`                                                 |
| moderate | @opentelemetry/core                     | GHSA-8988-4f7v-96qf | 1.30.1          | <2.8.0           | >=2.8.0  | `apps/web>lighthouse>@sentry/node>@opentelemetry/core`                                                 |
| moderate | @opentelemetry/instrumentation-knex     | GHSA-qqmp-wf37-98f9 | 0.44.1          | <0.65.0          | >=0.65.0 | `apps/web>lighthouse>@sentry/node>@opentelemetry/instrumentation-knex`                                 |
| moderate | @opentelemetry/instrumentation-mongoose | GHSA-qqmp-wf37-98f9 | 0.46.1          | <0.67.0          | >=0.67.0 | `apps/web>lighthouse>@sentry/node>@opentelemetry/instrumentation-mongoose`                             |
| moderate | @opentelemetry/instrumentation-mysql    | GHSA-qqmp-wf37-98f9 | 0.45.1          | <0.67.0          | >=0.67.0 | `apps/web>lighthouse>@sentry/node>@opentelemetry/instrumentation-mysql`                                |
| moderate | @opentelemetry/instrumentation-mysql2   | GHSA-qqmp-wf37-98f9 | 0.45.2          | <0.67.0          | >=0.67.0 | `apps/web>lighthouse>@sentry/node>@opentelemetry/instrumentation-mysql2`                               |
| moderate | @opentelemetry/instrumentation-pg       | GHSA-qqmp-wf37-98f9 | 0.51.1          | <0.73.0          | >=0.73.0 | `apps/web>lighthouse>@sentry/node>@opentelemetry/instrumentation-pg`                                   |
| moderate | @opentelemetry/instrumentation-tedious  | GHSA-qqmp-wf37-98f9 | 0.18.1          | <0.40.0          | >=0.40.0 | `apps/web>lighthouse>@sentry/node>@opentelemetry/instrumentation-tedious`                              |
| moderate | basic-ftp                               | GHSA-5pm8-86m8-9m6r | 5.3.1           | <=6.2.3          | >=6.2.4  | `apps/web>lighthouse>puppeteer-core>@puppeteer/browsers>proxy-agent>pac-proxy-agent>get-uri>basic-ftp` |
| moderate | basic-ftp                               | GHSA-r4jh-29pc-gfqr | 5.3.1           | <=6.2.2          | >=6.2.3  | `apps/web>lighthouse>puppeteer-core>@puppeteer/browsers>proxy-agent>pac-proxy-agent>get-uri>basic-ftp` |
| moderate | esbuild                                 | GHSA-67mh-4wv8-2f99 | 0.21.5          | <=0.24.2         | >=0.25.0 | `packages/ui>vite>esbuild`                                                                             |
| moderate | next-intl                               | GHSA-4c35-wcg5-mm9h | 3.26.5          | <=4.9.1          | >=4.9.2  | `apps/web>next-intl`                                                                                   |
| moderate | next-intl                               | GHSA-8f24-v5vv-gm5j | 3.26.5          | <4.9.1           | >=4.9.1  | `apps/web>next-intl`                                                                                   |
| moderate | vite                                    | GHSA-4w7w-66w2-5vf9 | 5.4.21          | <=6.4.1          | >=6.4.2  | `packages/ui>vite`                                                                                     |
| moderate | vite                                    | GHSA-698v-4r3x-3vcv | 5.4.21          | <=6.4.3          | >=6.4.4  | `packages/ui>vite`                                                                                     |
| moderate | vite                                    | GHSA-fx2h-pf6j-xcff | 5.4.21          | <=6.4.2          | >=6.4.3  | `packages/ui>vite`                                                                                     |
| moderate | vite                                    | GHSA-r825-w8mm-5pxw | 5.4.21          | <=6.4.3          | >=6.4.4  | `packages/ui>vite`                                                                                     |
| moderate | vite                                    | GHSA-rq7h-c2jc-7f22 | 5.4.21          | <=6.4.3          | >=6.4.4  | `packages/ui>vite`                                                                                     |
| moderate | vite                                    | GHSA-v6wh-96g9-6wx3 | 5.4.21          | <=6.4.2          | >=6.4.3  | `packages/ui>vite`                                                                                     |
| low      | vite                                    | GHSA-9jrq-w75r-8gcw | 5.4.21          | <=6.4.3          | >=6.4.4  | `packages/ui>vite`                                                                                     |

## Remaining advisories and accepted risk

| Severity | Package   | Advisory            | Installed      | Vulnerable        | Patched  | Path                                                       |
| -------- | --------- | ------------------- | -------------- | ----------------- | -------- | ---------------------------------------------------------- |
| high     | postcss   | GHSA-6g55-p6wh-862q | 8.4.31         | <=8.5.11          | >=8.5.12 | `apps/web>next>postcss`                                    |
| high     | postcss   | GHSA-r28c-9q8g-f849 | 8.4.31         | <=8.5.17          | >=8.5.18 | `apps/web>next>postcss`                                    |
| moderate | glob      | GHSA-3g3m-2fjr-6pw4 | 10.5.0, 11.1.0 | >=9.0.0 <13.0.7   | >=13.0.7 | `.>@gltf-transform/cli>@donmccurdy/caporal>glob`           |
| moderate | glob      | GHSA-qxr8-q827-836c | 13.0.7         | >=13.0.5 <=14.0.5 | >=14.0.6 | `apps/api>jest>@jest/core>@jest/reporters>glob`            |
| moderate | minimatch | GHSA-c859-jr93-m5j4 | 10.2.6, 9.0.9  | >=7.4.0 <=11.0.7  | >=11.0.8 | `.>@gltf-transform/cli>@donmccurdy/caporal>glob>minimatch` |
| moderate | minimatch | GHSA-g3hv-75wg-m249 | 10.2.6, 9.0.9  | >=7.0.0 <11.0.1   | >=11.0.1 | `.>@gltf-transform/cli>@donmccurdy/caporal>glob>minimatch` |
| moderate | postcss   | GHSA-fxqj-rqcc-2cmp | 8.4.31         | <=8.5.22          | >=8.5.23 | `apps/web>next>postcss`                                    |
| moderate | postcss   | GHSA-qx2v-qp2m-jg93 | 8.4.31         | <8.5.10           | >=8.5.10 | `apps/web>next>postcss`                                    |

### Why each remaining group is accepted

- **postcss 8.4.31 through `next` (2 high, 2 moderate).** `next` 15 pins postcss 8.4.31 inside its own package. No `next` 15.x release depends on a patched postcss (checked on the npm registry: `next@15.5.29` still pins 8.4.31). The only way to a patched copy is `next` 16, a major upgrade of the framework (React and App Router behaviour), which is not a safe change inside a security pass. The code that runs is the build-time CSS pipeline on our own stylesheets. Whether the advisory conditions can be triggered by our CSS is UNVERIFIED. Owner decision: plan `next` 16 as its own stage with its own tests.
- **glob and minimatch through `@gltf-transform/cli` (build tool for models), `jest` (tests) and `node-pg-migrate` (migrations CLI) (2 moderate glob, 2 moderate minimatch).** These are development tools that read patterns we write ourselves. They never run in the deployed site or API. The patched versions need a major bump of the tool that bundles them, and no release of those tools declares them yet.

## Checks run

CI on the pull request that carries this change. Results are in the PR description.
