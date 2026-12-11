# Stage 03 starting state (verified 2026-12-03, ~21:05 EET)

> **خلاصة عربية:** حالة المستودع وقت بدء المرحلة 03 كما تحققت فعلًا: الفروع، والـPRs المفتوحة، والقيود، وقاعدة J1، والفرق الواحد عن نص الأمر.

Verified with `git fetch --all`, `git log --oneline --graph --decorate --all`, and the GitHub PRs API. The master order's "current state" paragraph was checked against reality; one difference found, listed last.

## Branches

- `main` (remote/main): no Stage 02 work merged; only the first push.
- `fix/stage-02-1` at **3781449** "docs(stage-02.1): completion report - status NOT APPROVED, owner decides" (2026-12-03 20:56 +0200). This is the Stage 02.1 final head: green CI run 47179551243, all 6 jobs. Stage 03 branches stack from this SHA.
- `deploy/static-preview` at 1b99240: static export for the Netlify free preview (deploy-only branch).
- Older Stage 02 branches still exist remotely: `ci/pipeline`, `feat/web-foundation`, `feat/3d-spike`, `docs/stage-02-report`.

## Open PRs

- #9 `ci/pipeline` -> main: "ci: GitHub Actions pipeline" (open, not approved).
- #10 `feat/web-foundation` -> main: "feat(web): foundation with AR/EN RTL and three pages" (open, not approved).
- #11 `feat/3d-spike` -> main: "feat(3d): hero car spike" (open, not approved).
- #12 `docs/stage-02-report` -> main: "docs: Stage 02 completion report, decisions, changelog, demo script" (open, not approved).
- #13 `fix/stage-02-1` -> main: "Stage 02.1 fix round (P1-P8) - consolidated" (open, not approved). **Not in the order's current-state text**: opened 2026-12-03 as the P3d/P6 consolidation ("one consolidated PR into main"). It supersedes #9-#12 for review purposes; #9-#12 are left open and untouched, per the hard rules.

## Constraints carried into every job

Never push to main, never merge, never close/reopen/force-push #9-#12, never edit an applied migration, no paid service or sign-ups, synthetic fixtures only, no framework swaps, no owner decisions, Conventional Commits, one branch + one PR per job stacked on the previous, evidence block per job, Arabic default + English for every user-visible string.

## J1 base

`feat/s03-j1-fonts-gates` branches from 3781449 (tip of fix/stage-02-1).
