# Web authentication and CSRF (Stage 03, J5)

> **خلاصة عربية:** مصادقة الويب وCSRF في المرحلة 03: الكوكيز HttpOnly، ودوران التوكن، والخروج، وحماية المسارات.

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
