# Web authentication and CSRF (Stage 03, J5)

## Session model

- The browser never stores a token in `localStorage`. Both tokens live in
  HttpOnly cookies set by the Next.js route handlers:
  - `gap_access` (path `/`): the API access token. Sent only to our own
    `/api/admin/*` proxy route, which attaches it as a Bearer token to the API.
  - `gap_rt` (path `/api/auth`): the refresh token. It only travels to
    `/api/auth/*` route handlers, mirroring the API's own `/auth` cookie scoping.
- Cookies are `HttpOnly; SameSite=Lax; Secure` (Secure only in production).
- Refresh rotation: when an API call through the proxy returns 401, the proxy
  calls the API's `/auth/refresh` once with the `gap_rt` cookie, stores the
  rotated pair, and retries once. A rotated-out refresh token revokes the whole
  family server-side (Stage 02 behaviour, unchanged).
- Logout clears both cookies and best-effort calls the API's `/auth/logout`.

## CSRF

State-changing route handlers (`/api/auth/login`, `/api/auth/logout`, and every
non-GET `/api/admin/*` call) require the header `X-Requested-With:
XMLHttpRequest`. A cross-site form cannot set a custom header without a CORS
preflight, and the cookies are `SameSite=Lax`, so a third-party page cannot ride
the user's session. Tested in `apps/web/e2e/admin.spec.ts` ("CSRF:
state-changing proxy calls without X-Requested-With are refused"): both a
proxied admin mutation and a login POST without the header return 403.

## Route protection

`src/app/[locale]/admin/layout.tsx` is dynamic (`force-dynamic`, no
`setRequestLocale`) and checks the session server-side on every request: no
session -> 307 to `/<locale>/login`; a valid session without the admin role sees
a forbidden state. Client pages only fetch through `/api/admin/*`, which
enforces the API's own role guards (401/403) independently.

## Public sign-in / sign-up (separate pages)

- `/<locale>/sign-in` and `/<locale>/sign-up` are separate pages, never
  stacked tabs, linked by «ما عندكش حساب؟ إنشاء حساب» / «عندك حساب؟».
- Sign-in posts to `/api/auth/login` (the same session as the dealer parts
  flow). Sign-up posts to `/api/auth/register`, which proxies
  `POST /auth/register` on the API and sets the same HttpOnly cookies.
- Registration is refused with `403 REGISTRATION_CLOSED` unless the API
  deployment sets `PUBLIC_REGISTRATION=open` (a preview deployment refuses
  to boot with it open). The sign-up card shows that state plainly.
- A registered account is active with the plain `user` role only; no role
  can be requested. Duplicate email answers `409 EMAIL_TAKEN`. Register is
  throttled to 5/minute per client. Password minimum is 10 characters.
- Both forms honour a `?next=/<locale>/...` target on this site only and
  otherwise land on `/<locale>/parts/sell`.

## Part-offer expiry schedule

- A published offer lives 30 days from publishing or the last
  «لسه متوفرة» availability confirmation (`POST /part-offers/:id/confirm-availability`).
- Buyer reads exclude it the moment `expires_at` passes. The stored status
  is moved to `expired` by `PartsExpiryScheduler` inside the API process:
  once at startup, then hourly by default
  (`PARTS_EXPIRY_SWEEP_MS` to tune, floor 60s;
  `PARTS_EXPIRY_SWEEP_ENABLED=false` to disable). The admin
  `POST /admin/part-offers/expire-stale` remains as a manual trigger.
- An expired offer returns only through review; confirming availability on
  a past-window offer sends it to review instead of resurrecting it.
  «اتباعت» (`POST /part-offers/:id/sold`) is terminal and also recordable
  after expiry.
