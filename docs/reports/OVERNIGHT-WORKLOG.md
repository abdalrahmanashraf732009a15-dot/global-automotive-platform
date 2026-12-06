# Overnight sprint worklog — state of the work

Live document. Updated at the end of each run so the next run starts from facts, not from memory.

Branch: `sprint/vision-reports` (reports only, no code change to main).
Baseline: `8525b8b4c18edcd13fd02e0564873cd7418bb0f2`.

## Phase status

| Phase | State | Where the work is |
| --- | --- | --- |
| 0 Baseline | **done** | `docs/reports/OVERNIGHT-BASELINE.md` |
| 1 PR investigation | **done for all 14 PRs** (table, diffs, merge tests, CI per head, dependency graph, classification) | `OVERNIGHT-BASELINE.md` §4–§7 |
| 2 Data model | **done** | `docs/reports/DATA-MODEL-AUDIT.md`, `docs/reports/DATA-DICTIONARY.md` |
| 3 Automotive data quality | **checker written and self-tested**; findings classified | `tools/dataset/quality.py`, `tools/dataset/quality_selftest.py` |
| 4 Backend / API audit | started: vehicles module read end to end; findings in `DATA-MODEL-AUDIT.md` §7 | — |
| 5 Database and seed | not started | — |
| 6 CI reliability | not started (ci.yml read for the baseline) | — |
| 7 Studio architecture | not started | — |
| 8 3D asset rights | not started (PR #46 carries the sourcing audit) | — |
| 9 Frontend quality | not started (#62 unread beyond its body) | — |
| 10 Security | not started | — |
| 11 Performance | not started | — |
| 12 Test coverage | partial: the new dataset quality gate is a real test with a self-test | — |
| 13 PR recovery | not started (order and classification ready) | `OVERNIGHT-BASELINE.md` §6–§7 |
| 14 Documentation | started (data dictionary, this worklog) | — |
| 15 Final validation | not started | — |
| 16 Delivery package | not started | — |

## What this environment can and cannot prove

- Can: git, node 22, pnpm (warm store, `pnpm install --frozen-lockfile` takes ~18 s), python3, lint, format,
  typecheck, the node:test suites, the python dataset gates.
- Cannot: anything needing PostgreSQL (no server binary), docker, or a browser. Migrations, constraint tests,
  rollback, seed idempotency, API tests, Playwright, axe and Lighthouse are **NOT RUN** here and must be proven
  by CI.
- Push works. The fine-grained token is in the vault under "GitHub fine-grained token (global-automotive-platform)";
  `tools vault write-file --key password --name "GitHub fine-grained token (global-automotive-platform)" --return-channel whatsapp`
  materialises it at `/home/sandbox/.vault/github-fine-grained-token-global-automotive-platform-d42ca0/password`
  in the workspace box. Use it as a base64 `http.extraheader`, never in a URL and never printed.

## Next run, in order

1. **Phase 3 finish**: decide whether to wire `tools/dataset/quality.py` into the `dataset` CI job. It exits 1 only on
   provable contradictions (currently 0) and prints 10 review items. Wiring it means editing `.github/workflows/ci.yml`,
   which #42 rewrites wholesale — do it on its own branch (`sprint/vision-data-quality`) and expect one rebase.
2. **Phase 13**: replay #48's own commits onto main (`git rebase --onto main c9102d6 fix/admin-enum-labels`), resolve
   its 13 conflicts by taking main's side for the studio files, and push as `sprint/rec-48` — never force-push the
   original branch. Same shape for #54 (one conflict in `apps/web/package.json`) and #62 (stop: needs an owner
   visual decision).
3. **Phase 5**: static audit of `seed.ts` (the `vehicle_configurations is not empty` skip is the whole idempotency
   story; a partial failure inside the transaction is safe, a re-run after a manual delete is not), plus a written
   test plan CI can execute.
4. **Phase 4/6/10**: read `apps/api/src/{auth,admin,common}`, `.github/workflows/ci.yml`, and the security surface
   listed in the order.

## Findings that must not get lost

- #57 is already on main (head `a75ee8d` is an ancestor of `8525b8b`, merged via #61).
- `tools/dataset/verify.py` fails on main and CI never runs it (`ci.yml` runs only `invariants.py`).
- #53 supersedes #40 on meaning: `unavailable` must not be used for fields nobody read.
- The database and the curated dataset are two disjoint vehicle universes with no loader; the web app joins them on
  `make|model` and misses for every row.
