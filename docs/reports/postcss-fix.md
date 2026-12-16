# PR D — postcss override: the two high advisories are gone, the build is green

Baseline: `feat/vision-phase-a` = `e5693392`. Branch: `fix/postcss-override`. No `next` bump, no source change.

## What changed

One root-level override in `package.json`, plus the lockfile it produces:

```json
"pnpm": {
  "overrides": {
    "postcss": "^8.5.23"
  }
}
```

`^8.5.23` is the tightest range that clears every postcss advisory in the tree, not just the two high ones: the
highest floor any of them demands is `>=8.5.23` (GHSA-fxqj-rqcc-2cmp). The lockfile already carried a resolved
`postcss@8.5.34`, so the override reuses it instead of pulling a newer release; `node_modules/.pnpm` now holds a
single `postcss@8.5.34` and nothing else.

The vulnerable package was never a direct dependency. It came in transitively:
`apps/web > next@15.5.29 > postcss@8.4.31`. Next pins `postcss: 8.4.31` exactly in its own `dependencies`, which is
why the advisory could not be fixed from `apps/web/package.json` alone and why an override is the smallest correct
tool here.

Lockfile delta, in full:

- `postcss@8.4.31` removed from `packages` and `snapshots` (that version is also where `nanoid@3.3.20` and
  `source-map-js@1.3.0` were reached from, and those stay reachable through `postcss@8.5.34`, so nothing else moved).
- `next@15.5.29`'s snapshot now resolves `postcss: 8.5.34` instead of `8.4.31`.
- `overrides: postcss: ^8.5.23` recorded in the lockfile header.
- Net: 11 lines removed, 9 added. No other package version changed.

## Before / After — `pnpm audit --prod`

Both runs on the same machine, pnpm 10.9.0, Node 22.23.5, against the live npm advisory database.

| Severity  | Before | After |
| --------- | ------ | ----- |
| critical  | 0      | 0     |
| high      | **2**  | **0** |
| moderate  | 6      | 4     |
| low       | 0      | 0     |
| info      | 0      | 0     |
| **total** | **8**  | **4** |

Exit code was 1 in both runs (it stays non-zero while any advisory remains); the counts, not the exit code, are the
signal.

### The four postcss advisories that are now gone

All four were on the same path, `apps__web>next>postcss`, and all four disappear with the override:

| Severity | Advisory            | Vulnerable | Patched  |
| -------- | ------------------- | ---------- | -------- |
| high     | GHSA-6g55-p6wh-862q | <=8.5.11   | >=8.5.12 |
| high     | GHSA-r28c-9q8g-f849 | <=8.5.17   | >=8.5.18 |
| moderate | GHSA-qx2v-qp2m-jg93 | <8.5.10    | >=8.5.10 |
| moderate | GHSA-fxqj-rqcc-2cmp | <=8.5.22   | >=8.5.23 |

### What is still there (4 moderate, untouched by this PR)

| Severity | Package   | Advisory            | Path                                          | Patched  |
| -------- | --------- | ------------------- | --------------------------------------------- | -------- |
| moderate | minimatch | GHSA-g3hv-75wg-m249 | `packages__db>node-pg-migrate>glob>minimatch` | >=11.0.1 |
| moderate | minimatch | GHSA-c859-jr93-m5j4 | `packages__db>node-pg-migrate>glob>minimatch` | >=11.0.8 |
| moderate | glob      | GHSA-3g3m-2fjr-6pw4 | `packages__db>node-pg-migrate>glob`           | >=13.0.7 |
| moderate | glob      | GHSA-c6wh-w8c3-cv3g | `packages__db>node-pg-migrate>glob`           | >=14.0.6 |

These are the migration runner's file-matching libraries, not runtime request handling, and they were moderate before
this change and remain moderate after it. Fixing them means overriding `glob`/`minimatch` under `node-pg-migrate` or
moving off it; that is a separate decision and deliberately not bundled here.

## Build

`pnpm build` on the override: **passes**, exit 0.

- `apps/api` — `tsc -p tsconfig.build.json`, Done.
- `apps/web` — `next build` on Next.js 15.5.29: compiled successfully in 25.2s, type checking and linting clean, 275
  static pages generated, `Done`.

That is the check that matters for this override: Next ships `postcss@8.4.31` pinned and runs it over every
stylesheet during the build, so a successful production build on 8.5.34 is the evidence that the two minor versions
are compatible for this codebase. Nothing was bypassed to get there: no `--no-verify`, no frozen-lockfile escape, no
change to the `next` version.

## Reproduce

```bash
git checkout -B fix/postcss-override origin/feat/vision-phase-a
# add the pnpm.overrides block to package.json
pnpm install                 # rewrites pnpm-lock.yaml
pnpm audit --prod            # 2 high + 6 moderate before, 0 high + 4 moderate after
pnpm build                   # green
```

## Recommendation, not applied

No `next` bump is needed for this and none is included. If a future advisory lands on the `postcss` line that the
current override range cannot satisfy, the next lever is a `next` upgrade, which is its own PR with its own build
and audit evidence. Do not widen the override past `^8.5.23` to chase a green audit without re-running the build:
the pinned dependency is there because Next tests against it.
