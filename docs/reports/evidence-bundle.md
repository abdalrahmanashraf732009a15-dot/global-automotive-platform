# Evidence Bundle — Contents

## File

- `evidence-<ts>.tar.gz`
- SHA256: see `docs/reports/bundle-sha256.txt`
- Built by `scripts/bundle-evidence.sh` on the commit in `head.txt`, then checked with `scripts/verify-bundle.sh`.

## Structure

```text
evidence-<ts>/
head.txt              # git rev-parse HEAD
status.txt            # git status --porcelain
log.txt               # git log --oneline -50
verify.log            # pnpm verify
licenses.log          # pnpm check:licenses
phase.log             # pnpm check:phase
bidi.log              # pnpm check:bidi
contrast.log          # pnpm check:contrast
build.log             # pnpm build
unit.log              # pnpm test:unit
db.log                # pnpm test:db
open-prs.json         # gh pr list
state-audit.md
branch-diff-main-vs-phase-a.md
open-prs.md
open-prs.tsv
stale-branches.md
data-gap-133-120.md
data-gap-133-120.json
dom-verification.md
avif-pipeline-plan.json
i18n-a11y-audit.md
security-audit.md
migrations-verification.md
migrations-conflict.md         # from extra PR C
lighthouse-baseline.md
perf-deep-dive.md              # from extra PR E
postcss-fix.md                 # from extra PR D
deploy-prep.md                 # Phase 11
final-report.md
program-delivery-comment.md
licenses-audit.md
```

## Where each report comes from

Every phase report lives on its own branch, and none of those branches is merged into `feat/vision-phase-a`. The phase-13 branch is cut from `feat/vision-phase-a`, so `docs/reports/` there holds none of them. Each file below was read straight out of the branch that owns it (`git show origin/<branch>:docs/reports/<file>`) and copied into the bundle, so the bundle carries the real artifact, not a summary.

| File                                                                                            | Source branch                                   | In this bundle                                                                       |
| ----------------------------------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------ |
| `state-audit.md`                                                                                | `chore/audit-state` (#144)                      | yes                                                                                  |
| `branch-diff-main-vs-phase-a.md`, `open-prs.md`, `open-prs.tsv`, `stale-branches.md`            | `chore/triage` (#139)                           | yes                                                                                  |
| `data-gap-133-120.md`, `data-gap-133-120.json`                                                  | `chore/data-gap` (#140)                         | yes                                                                                  |
| `dom-verification.md`, `avif-pipeline-plan.json`                                                | `feat/dom-verification` (#148)                  | yes                                                                                  |
| `i18n-a11y-audit.md`                                                                            | `chore/i18n-a11y` (#147)                        | yes                                                                                  |
| `security-audit.md`                                                                             | `chore/security` (#141)                         | yes                                                                                  |
| `migrations-verification.md`                                                                    | `chore/migrations-verify` (#142)                | yes                                                                                  |
| `lighthouse-baseline.md`                                                                        | `chore/lighthouse` (#146)                       | yes                                                                                  |
| `deploy-prep.md`                                                                                | `deploy/preview-config` (#149)                  | yes                                                                                  |
| `final-report.md`, `program-delivery-comment.md`, `evidence-bundle.md`, `phase-13-checklist.md` | `docs/final-report` (this PR)                   | yes                                                                                  |
| `migrations-conflict.md`                                                                        | extra PR C (`chore/migrations-conflict-report`) | no — branch not pushed yet                                                           |
| `perf-deep-dive.md`                                                                             | extra PR E (`chore/perf-deep-dive`)             | no — branch not pushed yet                                                           |
| `postcss-fix.md`                                                                                | extra PR D (`fix/postcss-override`)             | no — branch not pushed yet                                                           |
| `licenses-audit.md`                                                                             | `chore/security` (#141)                         | no — that PR ships `security-audit.md`; the licence gate output is in `licenses.log` |

Phase 12's docs (`README.md`, `docs/runbook.md`, `docs/architecture.md`, `docs/decisions.md`, `docs/onboarding.md`) live in #150 and are not under `docs/reports/`, so this bundle's structure does not carry them; read them from that PR.

The three missing files are the reports of the extra PRs C, D and E, whose branches did not exist on the remote when this bundle was built (checked with `git ls-remote` / `git branch -r` on 2026-12-11 23:06 +02:00). Re-run `scripts/bundle-evidence.sh` after those branches land, or ask the Supervisor to attach them.

## Gate logs

`verify.log`, `licenses.log`, `phase.log`, `bidi.log`, `contrast.log`, `build.log`, `unit.log`, `db.log` are the raw output of the local gate run at the commit in `head.txt`. The script records a failing or un-runnable gate instead of stopping, so a log that ends in an error is a true record of the local environment, not a claim that the gate passed. The authoritative gate results for each phase are the CI runs on its PR.

## Verification

1. Download `evidence-<ts>.tar.gz`
2. Run `sha256sum evidence-<ts>.tar.gz`
3. Compare with `docs/reports/bundle-sha256.txt`
4. Extract: `tar -xzf evidence-<ts>.tar.gz`
5. Spot-check: `head.txt`, `verify.log`, `final-report.md`
6. Or run `bash scripts/verify-bundle.sh evidence-<ts>.tar.gz` — it checks the SHA against `docs/reports/bundle-sha256.txt` and then that every required file is present.
