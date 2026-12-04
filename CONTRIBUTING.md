# Contributing

- Work on a branch, open a pull request, wait for CI. Do not push to `main`.
- Commit messages follow Conventional Commits (`feat:`, `fix:`, `docs:`, `ci:`, `chore:`). A hook checks this.
- Run `pnpm verify` before you push. It runs the full local check set in order: `pnpm lint && pnpm format:check && pnpm typecheck && pnpm test && pnpm check:licenses`.
- Schema changes are new files in `packages/db/migrations` with an Up and a Down block. Never edit an applied migration.
- Any new image, model or font needs a licence record before it is merged.
- Do not claim something works unless you ran it. Put the command and its output in the PR.
