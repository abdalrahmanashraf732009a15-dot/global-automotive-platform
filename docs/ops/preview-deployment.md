# The restricted preview phase (GAP_PHASE=preview)

A Vercel preview deployment is not the public site and it is not a laptop. The two phases
the project had could not describe it: `private` refuses any non-localhost origin, so a
preview could not boot, and `public` is the commercial mode with the licensed-assets gate.
`preview` is the third mode, and it is deliberately narrow.

## What the mode requires

| Requirement                                                                                                | Why                                                                                                                                    | Refused when                                                            |
| ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `VERCEL_ENV=preview`                                                                                       | the mode exists for one environment only                                                                                               | anything else, including `production` and a laptop with no `VERCEL_ENV` |
| exactly one `WEB_ORIGIN`, `https`, equal to `https://$VERCEL_URL` or `https://$VERCEL_BRANCH_URL`          | the API's CORS allowlist is the origin a preview actually serves                                                                       | a list, a plain-http origin, a path, or any other host                  |
| `PUBLIC_REGISTRATION` not `open`                                                                           | a preview must not create real accounts                                                                                                | `PUBLIC_REGISTRATION=open`                                              |
| `PREVIEW_DATABASE_URL` and `PREVIEW_JWT_ACCESS_SECRET`, with `DATABASE_URL` and `JWT_ACCESS_SECRET` absent | the preview's database and session secret are its own, and it cannot fall back to the production values because it never receives them | either production name set, or either preview name missing              |

`GAP_PHASE=public` is refused on a preview deployment, and `GAP_PHASE=preview` is refused
everywhere else. Both refusals happen before the process listens, so a wrong value is a
failed boot, not a wrong site.

## What the mode serves

- **No indexing.** Every response carries `X-Robots-Tag: noindex, nofollow`, and
  `robots.txt` answers `Disallow: /`. Both come from `apps/web/scripts/preview-mode.mjs`,
  which is true only when `GAP_PHASE=preview` and `VERCEL_ENV=preview` are both set.
- **Registration closed.** The account routes are admin-only already; the flag makes the
  intent explicit and a preview refuses to boot with it open.
- **The API documentation stays off** unless the deployment sets `OPENAPI_DOCS=public`
  (META-011 item 8).

## Opening one surface for a design review

A template the order lists but the product keeps switched off - the dealer directory
today - can be reached on a review deployment by naming it:

```
GAP_REVIEW_SURFACES=DEALERS
```

The list is read in `apps/web/src/lib/features.ts`. It opens the named surfaces for that
deployment only, and it cannot open one in production: a `GAP_PHASE=public` build and a
`VERCEL_ENV=production` deployment both ignore it. Production is unchanged by
construction - the variable is not set there, and it would do nothing if it were. The
surface keeps its own `noindex` metadata either way.

## Where the rules live

| Side                         | File                                                         | Test                                     |
| ---------------------------- | ------------------------------------------------------------ | ---------------------------------------- |
| API                          | `apps/api/src/config/phase.ts`, `apps/api/src/config/env.ts` | `apps/api/test/phase.spec.ts`            |
| Web build and start          | `apps/web/scripts/check-phase.mjs`                           | `apps/web/scripts/check-phase.test.mjs`  |
| Web runtime (robots, header) | `apps/web/scripts/preview-mode.mjs`                          | `apps/web/scripts/preview-mode.test.mjs` |

The API and the web mirror each other on purpose: they deploy independently, and a rule that
exists on one side only is a rule a deploy can walk around.

## Setting a preview up

1. In the preview environment only: `GAP_PHASE=preview`, `VERCEL_ENV` is set by Vercel,
   `WEB_ORIGIN=https://$VERCEL_URL` (or the branch alias), `PUBLIC_REGISTRATION=closed`,
   `PREVIEW_DATABASE_URL`, `PREVIEW_JWT_ACCESS_SECRET`.
2. Do not copy `DATABASE_URL` or `JWT_ACCESS_SECRET` into the preview environment. The
   process refuses to boot if they are there.
3. Nothing in production changes: a production deployment keeps its own phase and its own
   variables.
