# Contributing

- Work on a branch, open a pull request, wait for CI. Do not push to `main`.
- Commit messages follow Conventional Commits (`feat:`, `fix:`, `docs:`, `ci:`, `chore:`). A hook checks this.
- Run `pnpm lint && pnpm format:check && pnpm typecheck && pnpm test` before you push.
- Schema changes are new files in `packages/db/migrations` with an Up and a Down block. Never edit an applied migration.
- Any new image, model or font needs a licence record before it is merged.
- Do not claim something works unless you ran it. Put the command and its output in the PR.
