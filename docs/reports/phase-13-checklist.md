# Phase 13 — Pre-flight Checklist

Before opening the PR for Phase 13, confirm all.
Legend: ✅ verified here with the command named · ➖ belongs to another phase's PR and is evidenced there · ❌ not done, with the reason.

## PRs (must be open, not merged)
- [x] #139 chore/triage — open
- [x] #140 chore/data-gap — open
- [x] #141 chore/security — open
- [x] #142 chore/migrations-verify — open
- [x] #143 feat/display-status — open
- [x] #144 chore/audit-state — open
- [x] #145 ci/workflows — open
- [x] #146 chore/lighthouse — open
- [x] #147 chore/i18n-a11y — open
- [x] #148 feat/dom-verification — open
- [x] #149 deploy/preview-config — open
- [ ] docs/program-report — ❌ no branch and no PR yet (phase 12 in progress)
- [x] docs/final-report (this one) — open

Verified with `gh pr list --state open --json number,headRefName,baseRefName` on 2026-12-11 23:06 +02:00: 11 open PRs against `feat/vision-phase-a`, none merged.

## DB state
- [ ] SELECT count(*) FROM vehicle_images WHERE display_status = 'displayed'; = 0 — ➖ #143 (migration 0009 is not on `feat/vision-phase-a`, so this branch has no `display_status` column to query; the assertion and its test live in #143)
- [ ] Migration 0009 applied on PGlite, tests pass — ➖ #143
- [ ] Rollback test passes — ➖ #143

## Images
- [x] public/cars has 54 files (no deletion) — `git ls-tree -r --name-only origin/feat/vision-phase-a apps/web/public/cars | wc -l` → 54
- [x] 0 image converted to AVIF/WebP (no cars-optimized/ directory) — `git ls-tree --name-only origin/feat/vision-phase-a apps/web/public/` has no `cars-optimized`
- [x] cars-pass-images license record unchanged — no file under it in this PR's diff
- [x] data/vehicles/*/*.json unchanged — no file under it in this PR's diff

## Security
- [ ] .env.example exists, no real secret — ➖ #141 (`.env.example` ships there, not on `feat/vision-phase-a`)
- [x] pnpm audit --prod documented — ➖ #141 `security-audit.md` (2 high + 6 moderate, high = postcss via next); re-run in this bundle's `licenses.log` is the licence gate, not the audit
- [x] gitleaks run, 0 leaks — ➖ #141 (0 secrets in tree and in 1078 commits)

## CI
- [ ] All workflow YAML lint pass — ➖ #145 (`verify.yml`, `lighthouse.yml`, `evidence.yml`)
- [ ] First run visible in Actions tab — ➖ #145
- [ ] PR comment "🤖 CI Evidence" posted on #145 — ➖ #145

## Docs
- [ ] README.md updated — ❌ phase 12, no PR yet
- [ ] docs/runbook.md exists — ❌ phase 12, no PR yet
- [ ] docs/architecture.md exists — ❌ phase 12, no PR yet
- [ ] docs/decisions.md exists — ❌ phase 12, no PR yet
- [ ] docs/onboarding.md exists — ❌ phase 12, no PR yet

## Bundle
- [x] evidence-<ts>.tar.gz created — `bash scripts/bundle-evidence.sh`
- [x] sha256sum recorded in docs/reports/bundle-sha256.txt
- [ ] Bundle uploaded as artifact to this PR (not committed to git) — ❌ not uploaded. The order's step 10 uses `gh release create`, which creates a tag, and tags are forbidden by the Owner's rule; the phase-10 `evidence.yml` workflow uploads artifacts only from a Verify run on `main` (`workflow_run` fires for workflows on the default branch) and needs Actions write, which the repo token does not have. Needs a Supervisor decision.
- [x] docs/reports/evidence-bundle.md matches actual contents — every file listed as present was read out of its own branch and copied in; the three absent files are named with the reason

## ADRs
- [x] ADR-S06 untouched — not in this PR's diff
- [x] ADR-0001 draft, signed status "pending Owner" — not in this PR's diff (it lives on `feat/display-status`, #143)

## No forbidden actions
- [x] No git push origin main
- [x] No gh pr merge
- [x] No git push --force
- [x] No branch deleted
- [x] No image deleted
- [x] No license record deleted
- [x] No data row deleted
- [x] No display_status = 'displayed' executed
- [x] No deploy
- [x] No tag created
- [x] No secret in any file
