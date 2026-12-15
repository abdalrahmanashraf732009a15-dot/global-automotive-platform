# Contributing

Everything here is checked by something. If a rule below is not enforced by a hook, a test or a CI
job, it is still a rule: the owner reads the pull request.

## Before you start

- Read [docs/ONBOARDING.md](docs/ONBOARDING.md) and get the site running locally. You cannot verify
  a change against a stack you cannot run.
- Read [ARCHITECTURE.md](ARCHITECTURE.md) for the pieces and the invariants, and
  [docs/architecture/decisions.md](docs/architecture/decisions.md) for the decisions already taken.
- Work on a branch and open a pull request against `feat/vision-phase-a`. `main` is the released
  line; nothing is pushed to it directly.
- One work package per pull request. A pull request that also refactors something unrelated is a
  pull request the reviewer cannot judge.

## Branches

Name a branch `<type>/<scope>`, lowercase, words joined by hyphens. The type says what the branch
does; the scope says what it touches.

| Type       | Use for                                               | Example                     |
| ---------- | ----------------------------------------------------- | --------------------------- |
| `feat`     | a work package or a new capability                    | `feat/m2-wp40-onboarding`   |
| `fix`      | a defect                                              | `fix/spec-hero-h1`          |
| `chore`    | tooling, budgets, housekeeping with no product change | `chore/bundle-budget`       |
| `docs`     | documentation only                                    | `docs/adr-m0`               |
| `ci`       | workflows and gates                                   | `ci/pipeline`               |
| `test`     | tests only                                            | `test/axe-storybook`        |
| `perf`     | performance work with measurements                    | `perf/lcp-home`             |
| `refactor` | behaviour-preserving restructuring                    | `refactor/vehicles-service` |

Rules that keep the branch list readable:

- Base every branch on the current `feat/vision-phase-a`, not on another feature branch. A stack of
  branches cannot be merged one at a time.
- A work package branch carries its number: `feat/m2-wp24-security`.
- Delete the branch after the merge. An abandoned branch that still matters belongs in
  `docs/management/PR_BACKLOG_REGISTER.md`, not in the branch list.
- Never force-push a branch another person is reviewing without saying so in the pull request.

## Commits

Conventional Commits, checked by `commitlint` through the `commit-msg` hook:

```
<type>(<scope>): <what changed, imperative, lower case>

<why it changed, and what you measured>
```

- Types: `feat`, `fix`, `docs`, `chore`, `ci`, `test`, `perf`, `refactor`, `build`, `revert`.
- The subject is the change, not the activity: `fix(api): refuse a price with no source`, not
  `fix(api): working on prices`.
- The body carries the evidence: the command and the line it printed. A commit that claims a number
  without the run behind it is a claim, not a measurement.
- One logical change per commit. A commit that mixes a migration with a copy change cannot be
  reverted cleanly.
- No secrets, no `.env`, no credentials, no customer data. `.env` is ignored; the hook does not
  check for secrets, so you are the check.
- Never edit an applied migration. A new migration is a new file with the next number from
  [docs/migrations-numbering.md](docs/migrations-numbering.md).

The `pre-commit` hook runs `lint-staged`: Prettier on staged text files, ESLint `--fix` on staged
TypeScript. If the hook rewrites a file, stage it again and commit; do not bypass the hook.

## Pull requests

Title: the same shape as the commit subject. Body: the template below, filled in. A pull request
without the verification section is not reviewable, because the reviewer would have to run
everything themselves to know what changed.

```markdown
## What

One paragraph: what this changes, in the repository's own words.

## Why

The order, defect or decision this serves. Link the issue, the ADR or the order number.

## How verified

The commands you ran and the line each printed. Not "tests pass": the command and its output.
State what you did NOT verify, and why (no device, no Docker, a job that is red on the base).

## Migration plan

Only when the pull request adds a migration, in this shape: What, Why, Dependencies, Rollback,
Estimated rows, Tested on.

## Rollback

How to undo this. For a migration: the Down block, and what it does to existing rows.

## Checklist

- [ ] based on the current `feat/vision-phase-a`
- [ ] `pnpm verify` passes locally
- [ ] the required checks are green, or the failure is the known debt listed in the README
- [ ] no paid service, no new dependency with a paid tier, no secret
- [ ] every new asset has a licence record (`pnpm check:licenses`)
- [ ] docs updated where a command, a number or a path changed
- [ ] a migration number taken from the register, not invented
```

Rules:

- **A merge needs `merge-approved` on the exact head SHA.** A push after the approval invalidates it;
  ask again. Approval of an earlier SHA is not approval of this one.
- **A red job is not automatically your change.** Read the base commit's run before you debug one,
  and never disable a step to make a pull request green. The Storybook `axe` step and `Admin console
e2e` were red on the base for weeks and went green with #204; the README lists the required set.
- **Do not touch these files in a work package that is not about them**:
  `apps/web/bundle-budget.json`, `.gate-config/bundle-budget-exceptions.yaml`,
  `apps/web/scripts/axe.mjs`, `.github/workflows/ci.yml`. A change to any of them moves a gate, and
  a gate that moves inside another work package hides what that work package measured.
- **No fake data, no placeholder numbers, no invented evidence.** A figure without a source stays
  out; a section you could not verify says so.
- **A changed command changes its documentation in the same pull request.** The README, the
  onboarding guide and `docs/ops/` are part of the change, not a follow-up.
- **A new internal link must resolve.** Relative links in Markdown are checked by review, so open
  the file you link to before you push.

## Migrations

1. Take the next free number from the register in
   [docs/migrations-numbering.md](docs/migrations-numbering.md). A number is reserved before it is
   written, and never reused.
2. Write `packages/db/migrations/NNNN_name.sql` with an Up and a Down block. Raw SQL, not a
   generator: the schema depends on triggers, guard functions, check constraints and partial
   indexes that a generator cannot own.
3. Put the plan in the pull request description before the migration runs anywhere.
4. Run `pnpm db:rollback:test` and `pnpm test:db`. A migration without a tested rollback is not
   finished.
5. Record a new reservation in the register table and in the decision log
   ([docs/architecture/decisions.md](docs/architecture/decisions.md)), in the same change.

## Assets and licences

- Every image, font, 3D model and dataset has a record naming its source, licence, attribution,
  retrieval date and licence link. `pnpm check:licenses` and `pnpm validate:licenses` are the gates.
- CC-BY-SA, CC-BY-NC, CC-BY-ND, view-only, personal-use-only and unknown licences are refused
  outright, for images and for 3D. Refusal is a drop, not a low score
  ([ADR-0018](docs/adr/ADR-0018-cc-by-sa-refused.md)).
- No Google Images, no Pinterest, no unlicensed file, no AI image passed off as a real model.
- Never convert an AVIF or WebP asset to another format to make a check pass; the pipeline owns
  re-encoding (`scripts/images/`, `apps/api/src/media/`).

## Documentation

- Every command in a document is a command somebody ran. If it does not work, fix the document in
  the same change.
- Prettier formats Markdown: run `pnpm exec prettier --write <file>` before committing.
- Do not add a link you have not opened. A path that looks right and 404s is worse than no link.

## Decisions

A decision that is not already recorded becomes a record, not a comment in a pull request. An ADR
file for a numbered decision, or a row in
[docs/architecture/decisions.md](docs/architecture/decisions.md) for the M1 log. The index of what
exists is [docs/adr/README.md](docs/adr/README.md).
