# Vercel preview: the configuration that already exists, and the steps left for the owner

WP2.2 of order 005. Branch `infra/vercel-preview`, cut from `feat/vision-phase-a` at
`e5693392`. Written 2026-12-12.

## The file this order named already exists on another branch

The order asked for `vercel.json` to be updated, and for a setup sheet. `vercel.json` is not on
`feat/vision-phase-a`: it is added by pull request #149 (`deploy/preview-config`, commit
`f1fbc94e`), which is open and not merged. That file already carries every item the order names,
so this branch does not create a second copy of it. Two branches adding the same path would leave
the owner to reconcile them, and the copy added here would be the one nobody maintains.

| What the order asked for     | `vercel.json` on #149                                | State           |
| ---------------------------- | ---------------------------------------------------- | --------------- |
| `framework: nextjs`          | `"framework": "nextjs"`                              | there           |
| `installCommand` pnpm frozen | `"installCommand": "pnpm install --frozen-lockfile"` | there           |
| `buildCommand` pnpm build    | `"buildCommand": "pnpm build"`                       | there           |
| `regions` fra1               | `"regions": ["fra1"]`                                | there           |
| `github` silent              | `"github": { "silent": true }`                       | there           |
| the four headers             | one block on `/(.*)`, all four                       | there           |
| API rewrites                 | none                                                 | deferred, below |

Read it without checking the branch out: `git show origin/deploy/preview-config:vercel.json`. The
reasoning around it, including `netlify.toml` and the pull-request note workflow, is in
`docs/reports/deploy-prep.md` on the same branch.

## Verification of that file (run on this branch)

```console
$ git show origin/deploy/preview-config:vercel.json | jq -e 'keys'
["$schema","buildCommand","framework","github","headers","installCommand","regions"]
$ git show origin/deploy/preview-config:vercel.json | jq -e '.headers | length'
1
```

Six configuration keys plus `$schema`, and one header block on `/(.*)` carrying
`X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`,
`Referrer-Policy: strict-origin-when-cross-origin` and
`Permissions-Policy: camera=(), microphone=(), geolocation=()`.

## Two things that file cannot settle on its own

### 1. The root directory (owner decision)

This is a pnpm workspace. `pnpm build` at the root builds every package with a build script,
`apps/api` included. With `framework: nextjs` and no `rootDirectory`, Vercel looks for a Next app
at the repository root and does not find one.

Two settings work, and they mean different previews:

| Setting                                 | What the preview shows                                                                         | What it costs                                                        |
| --------------------------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `rootDirectory: apps/web`               | The web app. Pages that read the catalogue render without data, because no API sits behind it. | The order's `buildCommand` still applies. No API in the preview.     |
| Repository root, filtered build command | The web app, with an API build                                                                 | The build command is no longer `pnpm build`, so it leaves the order. |

Neither is chosen here. It is the owner's call when the project is created, and it is item 1 in
`deploy-prep.md`.

### 2. The API rewrite (a later step, not now)

The web app calls the API on the server: `API_URL` is read at `apps/web/src/lib/api.ts:40`,
`apps/web/src/lib/server-auth.ts:18`, `apps/web/src/app/api/auth/login/route.ts:4` and
`apps/web/src/app/api/auth/logout/route.ts:5`. A rewrite only helps once an API host exists.
Pointed at a host that does not exist, it turns every catalogue page into a failed fetch, so it is
recorded here instead of written into the file.

What it will look like when the API has a host: one entry in a `rewrites` array whose
`destination` is that host. The API sets no global route prefix (`apps/api/src/main.ts` sets
none; the controllers are mounted at `vehicles`, `builds`, `auth`, `media`, `studio`, `admin`,
`users` and `health`), while the web app already owns its own `/api/*` routes for login and
logout. Choosing the source path is a decision for whoever deploys the API, so it is not guessed
here.

## Owner steps

1. Create the Vercel account on the $0 plan, with the project's official Google account
   (`abdalrahmanashraf732009a15@gmail.com`). No agent creates an account. The plan's current
   limits are on <https://vercel.com/pricing> and were not measured for this change.
2. Land #149 on `feat/vision-phase-a`, or point the first project at `deploy/preview-config` for a
   first look. Vercel reads `vercel.json` from whichever branch it builds.
3. Import the repository into a new project, and set the root directory from the decision above.
4. Add the environment values, preview scope only: `API_URL`, `SITE_URL`, `GAP_BUILD_SHA`. Do not
   add `DATABASE_URL`: the web app does not import `@gap/db` and does not talk to Postgres, and
   only the API does.
5. Deploy a preview. A build that stops at the phase gate is the gate working: with
   `NODE_ENV=production` and no `GAP_PHASE`, `apps/web/scripts/check-phase.mjs` refuses to guess
   whether the deploy is public. Set `GAP_PHASE=private` for an internal preview, and `public`
   only once licensed assets have replaced every placeholder.
6. Check the preview: the four headers and `x-gap-build-sha` on the response, and that header's
   value against `git rev-parse HEAD`. Two sources set headers here: the four edge headers come
   from `vercel.json`, and `x-gap-build-sha` comes from `apps/web/next.config.ts`.
7. Record the preview URL in `docs/reports/`.
8. A production domain and a production deploy wait for the owner's explicit word, and for
   licensed assets.

## What this branch does not do

- No project, no account, no repository link, no domain, no environment value.
- No deploy, no deploy hook, no token. Nothing in CI deploys anything.
- No second `vercel.json`, and no edit to #149's branch.
- No secret. Every name above is a variable name, never a value.

## Reverting

One file. `git revert <sha>` restores the tree, and nothing outside the repository changed.
