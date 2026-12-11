# Bundle-budget baselines on `feat/vision-phase-a`

**Date:** 2026-12-12
**Branch:** `chore/bundle-budget`, cut from `origin/feat/vision-phase-a` (`e569339`)
**Gate:** `.github/workflows/ci.yml` → job `web-build` → step `Bundle budget (first-load JS per route)`
**Script:** `apps/web/scripts/check-bundle-budget.mjs`
**Config:** `apps/web/bundle-budget.json`

There is no `.bundle-budget.json` in this repo and no gate reads one. The gate parses the
`next build` route table (`First Load JS` per route plus the chunk shared by every route) out of
the build log and compares it against `apps/web/bundle-budget.json`: each route passes while it
stays within `baseline + allowanceKb` (`allowanceKb` is 8), and a route that is not listed fails
until somebody adds its baseline on purpose. The shared chunk is compared against `sharedKb` (111).

## Status

The gate was red on `feat/vision-phase-a` with **14 breaches**: the homepage over its ceiling, and
13 routes that did not exist when the baselines were first measured and therefore had no baseline.

After this change the gate reports **1 breach**: `/[locale]`. That breach is deliberate and is
declared technical debt below. It was not fixed here, not ignored, and not re-labelled as a pass.

|        | Breaches | Which                                                        |
| ------ | -------- | ------------------------------------------------------------ |
| Before | 14       | `/[locale]` 122 kB > 114 kB, plus 13 routes with no baseline |
| After  | 1        | `/[locale]` 122 kB > 114 kB (baseline 106 + 8)               |

### What changed in the config

13 baselines added, each set to the value that route measured in the same build that produced the
failing run. No existing baseline moved, `allowanceKb` stayed at 8, and `sharedKb` stayed at 111.

| Route                    | Baseline now | Ceiling (baseline + 8) |
| ------------------------ | ------------ | ---------------------- |
| `/[locale]/about`        | 103          | 111                    |
| `/[locale]/account`      | 106          | 114                    |
| `/[locale]/cars/compare` | 109          | 117                    |
| `/[locale]/community`    | 106          | 114                    |
| `/[locale]/contact`      | 103          | 111                    |
| `/[locale]/dealers`      | 141          | 149                    |
| `/[locale]/garage`       | 106          | 114                    |
| `/[locale]/markets`      | 107          | 115                    |
| `/[locale]/privacy`      | 103          | 111                    |
| `/[locale]/services`     | 106          | 114                    |
| `/[locale]/sign-in`      | 119          | 127                    |
| `/[locale]/terms`        | 103          | 111                    |
| `/[locale]/workshops`    | 131          | 139                    |

A baseline set to today's measurement is not a ceiling raise: those routes had no ceiling at all,
and the gate failed them on principle rather than on size. Setting the baseline to the measured
value keeps them exactly as strict as every route that was already listed, with the same 8 kB of
growth allowance.

## The debt: `/[locale]`

`/[locale]` (the homepage, `/ar` and `/en`) measures **122 kB** of first-load JS against a ceiling
of **114 kB** (baseline 106 + 8). It is **16 kB over its baseline**, which is the largest single
jump on this branch. It stays failing on purpose:

- The homepage is the most visible route on the platform and the one that must not be allowed to
  drift, so its ceiling is the last number to move.
- Raising the baseline from 106 to 122 would turn a red gate green without removing a byte from
  what a phone downloads. That is exactly the failure mode this gate exists to prevent.

Every other route that grew on this branch is still inside its allowance: `/[locale]/cars` 120 → 123
(limit 128), `/[locale]/login` 117 → 120 (limit 125), `/[locale]/studio` 105 → 108 (limit 113),
`/[locale]/cars/[id]` 107 → 108 (limit 115), `/[locale]/studio/compare` 103 → 104 (limit 111).
The shared chunk went 103 kB against a 111 kB limit.

## Fix plan

In a **separate PR**, not this one:

1. Move the homepage hero and gallery images to `next/image` with explicit `srcset`/`sizes` per
   breakpoint, so the browser downloads one correctly sized file per slot instead of the largest.
2. Re-run this gate on the same command and paste the raw log. The target is `/[locale]` at or
   under 114 kB, at which point the gate goes green on its own numbers and the debt entry is
   deleted from this document.
3. If the route cannot get under 114 kB, that is an owner decision with the measured number in
   hand, recorded here first and in the PR second, before any number in `bundle-budget.json`
   changes.

## Rule for anyone touching this gate

**Do not raise a ceiling quietly.** `allowanceKb`, `sharedKb`, or any route baseline may only move
in a PR that states the old number, the new number, why, and who decided. Turning a failing route
green by editing `bundle-budget.json` without that record is the one thing this gate cannot
detect on its own, so it is written down here.

## How these numbers were produced

Hosted Actions minutes on this repo are exhausted until early January, so this follows the local
gate policy already in force: the gate runs locally and the raw log is pasted per PR.

```bash
# same commit as origin/feat/vision-phase-a
git rev-parse HEAD                     # e56933929f421efb0223c3a059d59837190a3f3e
pnpm install --frozen-lockfile
GAP_PHASE=private WEB_ORIGIN=http://localhost:3000 API_URL=http://localhost:4000 \
  pnpm --filter @gap/web build 2>&1 | tee /tmp/web-build.log
node apps/web/scripts/check-bundle-budget.mjs /tmp/web-build.log apps/web/bundle-budget.json
```

Node `v22.23.5`, the same major CI pins. The route table is produced by the build itself, so these
numbers are the numbers a runner would see on the same commit.

## Raw gate output

### Before — 14 breaches

```text
PASS (shared by all routes)        103 kB  limit 111
PASS /_not-found                   104 kB  limit 112
FAIL /[locale]                     122 kB  limit 114
PASS /[locale]/[...rest]           103 kB  limit 111
FAIL /[locale]/about               103 kB  limit none
FAIL /[locale]/account             106 kB  limit none
PASS /[locale]/admin               103 kB  limit 111
PASS /[locale]/admin/moderation    117 kB  limit 125
PASS /[locale]/admin/parts         103 kB  limit 111
PASS /[locale]/admin/users         117 kB  limit 125
PASS /[locale]/cars                123 kB  limit 128
PASS /[locale]/cars/[id]           108 kB  limit 115
FAIL /[locale]/cars/compare        109 kB  limit none
FAIL /[locale]/community           106 kB  limit none
FAIL /[locale]/contact             103 kB  limit none
FAIL /[locale]/dealers             141 kB  limit none
FAIL /[locale]/garage              106 kB  limit none
PASS /[locale]/login               120 kB  limit 125
FAIL /[locale]/markets             107 kB  limit none
FAIL /[locale]/privacy             103 kB  limit none
FAIL /[locale]/services            106 kB  limit none
FAIL /[locale]/sign-in             119 kB  limit none
PASS /[locale]/studio              108 kB  limit 113
PASS /[locale]/studio/compare      104 kB  limit 111
PASS /[locale]/studio/measure      106 kB  limit 114
FAIL /[locale]/terms               103 kB  limit none
FAIL /[locale]/workshops           131 kB  limit none
PASS /api/admin/[...path]          103 kB  limit 111
PASS /api/auth/login               103 kB  limit 111
PASS /api/auth/logout              103 kB  limit 111
PASS /api/builds/[...path]         103 kB  limit 111
PASS /api/studio/[...path]         103 kB  limit 111
PASS /icon.svg                       0 kB  limit 8
PASS /robots.txt                   103 kB  limit 111

bundle budget: 14 breach(es)
- /[locale] 122 kB > 114 kB (baseline 106 + 8)
- /[locale]/about (103 kB) has no baseline in bundle-budget.json; add one deliberately
- /[locale]/account (106 kB) has no baseline in bundle-budget.json; add one deliberately
- /[locale]/cars/compare (109 kB) has no baseline in bundle-budget.json; add one deliberately
- /[locale]/community (106 kB) has no baseline in bundle-budget.json; add one deliberately
- /[locale]/contact (103 kB) has no baseline in bundle-budget.json; add one deliberately
- /[locale]/dealers (141 kB) has no baseline in bundle-budget.json; add one deliberately
- /[locale]/garage (106 kB) has no baseline in bundle-budget.json; add one deliberately
- /[locale]/markets (107 kB) has no baseline in bundle-budget.json; add one deliberately
- /[locale]/privacy (103 kB) has no baseline in bundle-budget.json; add one deliberately
- /[locale]/services (106 kB) has no baseline in bundle-budget.json; add one deliberately
- /[locale]/sign-in (119 kB) has no baseline in bundle-budget.json; add one deliberately
- /[locale]/terms (103 kB) has no baseline in bundle-budget.json; add one deliberately
- /[locale]/workshops (131 kB) has no baseline in bundle-budget.json; add one deliberately
```

### After — 1 breach

```text
PASS (shared by all routes)        103 kB  limit 111
PASS /_not-found                   104 kB  limit 112
FAIL /[locale]                     122 kB  limit 114
PASS /[locale]/[...rest]           103 kB  limit 111
PASS /[locale]/about               103 kB  limit 111
PASS /[locale]/account             106 kB  limit 114
PASS /[locale]/admin               103 kB  limit 111
PASS /[locale]/admin/moderation    117 kB  limit 125
PASS /[locale]/admin/parts         103 kB  limit 111
PASS /[locale]/admin/users         117 kB  limit 125
PASS /[locale]/cars                123 kB  limit 128
PASS /[locale]/cars/[id]           108 kB  limit 115
PASS /[locale]/cars/compare        109 kB  limit 117
PASS /[locale]/community           106 kB  limit 114
PASS /[locale]/contact             103 kB  limit 111
PASS /[locale]/dealers             141 kB  limit 149
PASS /[locale]/garage              106 kB  limit 114
PASS /[locale]/login               120 kB  limit 125
PASS /[locale]/markets             107 kB  limit 115
PASS /[locale]/privacy             103 kB  limit 111
PASS /[locale]/services            106 kB  limit 114
PASS /[locale]/sign-in             119 kB  limit 127
PASS /[locale]/studio              108 kB  limit 113
PASS /[locale]/studio/compare      104 kB  limit 111
PASS /[locale]/studio/measure      106 kB  limit 114
PASS /[locale]/terms               103 kB  limit 111
PASS /[locale]/workshops           131 kB  limit 139
PASS /api/admin/[...path]          103 kB  limit 111
PASS /api/auth/login               103 kB  limit 111
PASS /api/auth/logout              103 kB  limit 111
PASS /api/builds/[...path]         103 kB  limit 111
PASS /api/studio/[...path]         103 kB  limit 111
PASS /icon.svg                       0 kB  limit 8
PASS /robots.txt                   103 kB  limit 111

bundle budget: 1 breach(es)
- /[locale] 122 kB > 114 kB (baseline 106 + 8)
```
