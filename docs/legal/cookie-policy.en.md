> **DRAFT — NOT LEGAL ADVICE.** Drafted 2026-12-14 from the code on branch `feat/m2-wp18-legal`
> (base `c85f092d`). It has not been reviewed by a lawyer and must not be published as it stands.
> Every `[[PLACEHOLDER]]` has to be filled by the owner first; the list is in [README.md](README.md).
> The Arabic version is [cookie-policy.ar.md](cookie-policy.ar.md).

# Cookie Policy — VISION

Version: draft 0.1 · Date: 2026-12-14 · Controller: `[[OPERATOR_LEGAL_NAME]]`

## 1. What this covers

Cookies are small values a site asks your browser to store and send back on later requests. This page
lists every cookie the site can set, what each one is for, how long it lives, and what happens if you
block it. It also lists what the site deliberately does not use.

## 2. The cookies the site sets

| Name          | Set by                                            | Purpose                                                    | Content                                 | Path                                       | Lifetime                                                      | Flags                                              |
| ------------- | ------------------------------------------------- | ---------------------------------------------------------- | --------------------------------------- | ------------------------------------------ | ------------------------------------------------------------- | -------------------------------------------------- |
| `gap_access`  | The site, on sign-in                              | Carries the short-lived access token for a staff session   | The access token (an opaque JWT)        | `/`                                        | 24 hours                                                      | `HttpOnly`, `SameSite=Lax`, `Secure` in production |
| `gap_rt`      | The site, on sign-in                              | Carries the refresh token so a session can be renewed      | The refresh token, rotated on every use | `/api/auth`                                | 30 days                                                       | `HttpOnly`, `SameSite=Lax`, `Secure` in production |
| `NEXT_LOCALE` | The site's language routing, on a language switch | Remembers the language you chose for the rest of the visit | The locale code, `en` or `ar`           | The page's own directory (library default) | Session: no expiry is set, so it goes when the browser closes | `SameSite=Lax`; not `HttpOnly`                     |

The first two belong to a staff or administrator sign-in. **A visitor who never signs in receives
neither of them.** The third, `NEXT_LOCALE`, is set by the site's language routing, and only when you
switch language to one that differs from the language your browser asks for: it stores the two-letter
code (`en` or `ar`) and nothing else, has no expiry, and goes when the browser closes. None of the
three is used to recognise, profile or follow a visitor, and none is read by advertising or analytics
code, because the site runs none.

The API service also sets its own refresh cookie, scoped to its own `/auth` path on its own origin.
It is exchanged server-side between the site and the API, so it does not appear in a visitor's
browser.

## 3. What the site does not use

- **No analytics or measurement cookies.** No Google Analytics, no Plausible, no PostHog, no
  heatmap, no session recording, no A/B tool.
- **No advertising or retargeting cookies**, and no advertising pixels.
- **No third-party cookies of any kind.** Fonts, images and icons are served from the site itself, so
  a page load does not call another domain.
- **No browser storage for tracking.** The site writes nothing to `localStorage` or
  `sessionStorage`; the compare board keeps its selection in the page and its URL only.
- **No consent banner today**, because every cookie listed above does one job the person asked for —
  a sign-in they started, or a language they chose — and nothing else is set.

## 4. If that changes

The rule in this repository is that a page describing collection is updated **before** the thing
runs, not after. Adding analytics, advertising, embedded third-party media or a preference cookie
means, in this order: add the cookie to this page, add the consent mechanism the law requires for it,
then switch it on. A non-essential cookie is not shipped without consent.

## 5. Managing cookies

You can block or delete cookies in your browser's settings. Blocking the session cookies does not
change the catalogue, the studio or the directories, because none of them needs a session; it only
prevents a staff sign-in from working, and deleting `gap_rt` ends the session. Deleting
`NEXT_LOCALE` only means the site asks your browser's language again on the next visit.

`[[OWNER_DECISION: the browser-help links to publish, per locale]]`

## 6. Contact

Questions about this page: `[[CONTACT_EMAIL]]`. The privacy policy describes the rest of the data
handling ([privacy-policy.en.md](privacy-policy.en.md)).

## 7. Where each statement in this draft comes from

This section is not part of the published policy.

| Claim                                   | Evidence in this repository                                                                                                                                                                                                                                                                          |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `gap_access` and its flags and lifetime | `apps/web/src/lib/server-auth.ts` (`setSessionCookies`: `path: '/'`, `maxAge: 60 * 60 * 24`)                                                                                                                                                                                                         |
| `gap_rt` and its flags and lifetime     | `apps/web/src/lib/server-auth.ts` (`path: '/api/auth'`, `maxAge: 60 * 60 * 24 * 30`); `apps/api/src/auth/auth.controller.ts` (`REFRESH_COOKIE`, `path: '/auth'`, `refreshTtlDays`)                                                                                                                   |
| `NEXT_LOCALE`, its purpose and lifetime | `apps/web/src/middleware.ts` (`createMiddleware(routing)`) and `apps/web/src/i18n/routing.ts`, which does not set `localeCookie: false`; next-intl's documented default sets a session `NEXT_LOCALE` cookie on a language switch (https://next-intl.dev/docs/routing/configuration, §`localeCookie`) |
| Both are `HttpOnly`, `SameSite=Lax`     | Same two files                                                                                                                                                                                                                                                                                       |
| `Secure` only in production             | `apps/web/src/lib/server-auth.ts` (`secure()`), `apps/api/src/config/env.ts` (`cookieSecure`)                                                                                                                                                                                                        |
| No analytics or third-party scripts     | No analytics dependency in `apps/web/package.json`; no external font or script host in the layout                                                                                                                                                                                                    |
| No `localStorage` or `sessionStorage`   | No call anywhere in `apps/web/src`                                                                                                                                                                                                                                                                   |
| No other cookie is set                  | The only `cookies().set(...)` calls are the two in `apps/web/src/lib/server-auth.ts` and the API's `gap_rt`; `NEXT_LOCALE` comes from the routing middleware                                                                                                                                         |
