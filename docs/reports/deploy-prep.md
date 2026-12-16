# Deploy preparation: preview configuration only

Phase 11 of the VISION stabilisation programme. Branch `deploy/preview-config`, cut from
`feat/vision-phase-a` at `e56933929f421efb0223c3a059d59837190a3f3e`
(2026-12-10T16:02:15+02:00).

Nothing in this change deploys anything. It states how a build of this repository would be
made on two hosts, and it puts a note on new pull requests so that nobody reads a pull
request as "a preview is building somewhere".

## The four files

| File                                 | State | What it holds                                                                                                                                                              |
| ------------------------------------ | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `vercel.json`                        | new   | framework `nextjs`, `installCommand` `pnpm install --frozen-lockfile`, `buildCommand` `pnpm build`, region `fra1`, `github.silent: true`, four response headers on `/(.*)` |
| `netlify.toml`                       | new   | build command `pnpm build`, publish `apps/web/.next`, `NODE_VERSION` 22, `PNPM_VERSION` 10.9, the same four headers on `/*`                                                |
| `.github/workflows/preview-link.yml` | new   | comments on a newly opened or reopened pull request: no deploy is automatic, a preview needs the owner to link the repository, a production deploy needs the owner's word  |
| `docs/reports/deploy-prep.md`        | new   | this report                                                                                                                                                                |

The four headers, the same values on both hosts:

| Header                   | Value                                      |
| ------------------------ | ------------------------------------------ |
| `X-Frame-Options`        | `SAMEORIGIN`                               |
| `X-Content-Type-Options` | `nosniff`                                  |
| `Referrer-Policy`        | `strict-origin-when-cross-origin`          |
| `Permissions-Policy`     | `camera=(), microphone=(), geolocation=()` |

## What this change does

- Says, in each host's own file format, how the Next.js app in this workspace is installed
  and built, which region to use, and which Node and pnpm versions to run.
- Sets the four headers at the edge, so a preview reads the same on either host.
- Adds one workflow that writes one comment on a pull request and stops there.
- Keeps the hosting choice open. Both files exist and nothing in the repository prefers one.

## What this change does not do

- **No project.** Neither file creates a Vercel or Netlify project, links an account,
  connects a domain or reserves a name. Both hosts read these files only after the owner
  creates a project and points it at this repository.
- **No deploy.** No preview and no production deploy, no deploy hook, no CLI invocation, no
  token, no environment. The workflow's only side effect is a pull-request comment.
- **No secret.** No token, key or environment value is added. The workflow uses the token the
  run already has and writes a comment with it.
- **No paid feature.** Neither file references a paid plan or add-on. The plan is chosen when
  the project is created, and its current limits were not measured here.
- **No application change.** `apps/web/next.config.ts` keeps `poweredByHeader: false` and its
  `x-gap-build-sha` header. The host headers are additions at the edge, not replacements.
- **No branch touched.** `deploy/free-preview` (a `render.yaml`) and `deploy/static-preview`
  (a `netlify.toml` that published a committed static export) are older attempts, still
  unmerged. Nothing here depends on them and neither is changed.

## Open items a preview still needs

These are decisions, not work this branch can finish, so they are recorded rather than
guessed:

1. **Root directory.** This is a pnpm workspace. The Next app is `apps/web`, and `pnpm build`
   at the root builds every package, `apps/api` included. With `framework: nextjs` and no
   `rootDirectory`, Vercel looks for a Next app at the repository root and will not find one.
   Two settings work, and they mean different previews: root `apps/web` (a UI preview with no
   API), or the repository root with a filtered build (which needs a different build command
   than the one this order names). Left open because the order named the commands, not the
   directory.
2. **The API.** The web app reads `API_URL` on the server (`apps/web/src/lib/api.ts:40`,
   `apps/web/src/lib/server-auth.ts:18`, `apps/web/src/app/api/auth/login/route.ts:4`,
   `apps/web/src/app/api/auth/logout/route.ts:5`), and the catalogue pages fetch from it. A
   web-only preview with no reachable API renders without catalogue data, so either the API is
   deployed as well or the preview is declared UI-only.
3. **Environment values**, none of them committed: `API_URL`; `SITE_URL`
   (`apps/web/src/app/[locale]/layout.tsx:34`, canonical and sitemap); `GAP_BUILD_SHA` or
   `NEXT_PUBLIC_GAP_BUILD_SHA` (`apps/web/next.config.ts`, so a screenshot carries its own
   commit); optional `GAP_DATA_DIR` (`apps/web/src/lib/completeness.ts`).
4. **Netlify publish path.** `apps/web/.next` is the Next build output, not a static
   directory, so that deploy depends on Netlify's Next.js runtime. A static route would need
   `output: 'export'` in `apps/web/next.config.ts` and `apps/web/out`, which is a product
   decision (the old `deploy/static-preview` branch took it) and is not taken here.
5. **Region.** `fra1` is set for Vercel and Netlify has no region set. Neither was measured
   against the owner's visitors in Egypt and the Gulf, so the region is worth confirming when
   the project is created.
6. **Fork pull requests.** The comment workflow uses `pull_request_target`, not
   `pull_request`: a pull request from a fork gets a read-only token on `pull_request` and the
   comment would fail there. The job checks out no pull-request code and runs only a fixed
   comment, so the write token never touches unreviewed content. It runs from the base branch,
   which means it starts commenting once this file is on `feat/vision-phase-a`.

## Steps after the owner approves

1. The owner links this repository to one host from their own account, Vercel or Netlify. No
   agent does this and no token is stored for it.
2. Choose the root directory and build command from item 1 above.
3. Add the values from item 3 in the host's dashboard, preview scope only, production scope
   left untouched.
4. Deploy a preview from `deploy/preview-config`, or from `feat/vision-phase-a` after this
   lands.
5. Check the preview: `curl -sI` for the four headers, and the page's `x-gap-build-sha` against
   `git rev-parse HEAD`.
6. Treat the public launch as its own decision. A production domain and a production deploy
   wait for the owner's explicit word and for licensed assets to replace the placeholders, as
   the private-demo decision of Dec 4 requires.
7. Record the preview URL in `docs/reports/` and in the delivery bundle.

## Verification

| Check              | Tool                                                          | Result                                                                                                     |
| ------------------ | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `vercel.json`      | `jq -e`                                                       | parses; six keys present; one header block                                                                 |
| `netlify.toml`     | a TOML 1.0 parser (`tomli`)                                   | parses; build command, publish, both versions, one header block                                            |
| `preview-link.yml` | `actionlint 1.7.7`                                            | exit 0, no findings                                                                                        |
| Formatting         | `prettier --check`                                            | clean on the JSON, YAML and Markdown files; prettier does not format TOML, so `netlify.toml` is outside it |
| Secrets            | pattern scan of the four files for token shapes and key names | no match                                                                                                   |
| Deploy             | none run                                                      | no project created, no account linked, no environment created                                              |

`actionlint` is not part of this repository's toolchain: the release binary was downloaded for
this check only and nothing was added to the repository or to CI.

## Revert

One commit. `git revert <sha>` restores the tree, and nothing outside the repository changed,
so there is nothing else to undo.
