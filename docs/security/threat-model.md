# Threat model: public API (M2)

Scope: the HTTP API in `apps/api` as it is deployed behind the web tier, plus the
browser-to-web-tier and web-tier-to-API hops. Written for WP24 (order 042 Part D).
Everything here describes this repository; deployment facts that the code cannot prove
(TLS termination, CDN behaviour, log shipping) are marked **assumed** or **open**.

## Assets

| Asset                         | Why it matters                                                                 | Where it lives                                         |
| ----------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------ |
| User accounts and credentials | One account is one person's identity on the platform                           | `users`, `auth_sessions`                               |
| Refresh tokens                | A stolen one is a session until it is revoked                                  | `auth_sessions` (hashed), `gap_rt` cookie              |
| Catalog data                  | The product. Wrong or unlicensed rows are a legal and trust problem            | `vehicles`, `vehicle_configurations`, `vehicle_images` |
| Image and 3D licences         | Publishing an unlicensed asset is a licensing breach                           | `image_licenses`, `assets`                             |
| Admin surface                 | Bulk approval and audit data; one compromised admin token is the whole catalog | `admin/*` routes, `user_roles`                         |
| Builds and garage data        | Users' saved configurations                                                    | `builds`, `build_items`                                |
| Audit trail                   | Who approved what, when                                                        | `admin_audit`                                          |

## Actors

| Actor                          | Capability                                                               | Assumed motivation                                |
| ------------------------------ | ------------------------------------------------------------------------ | ------------------------------------------------- |
| Anonymous visitor              | Reads public catalog routes, can register (closed in stage 1) and log in | Scraping, credential stuffing, flood              |
| Signed-in user                 | Owns their builds and garage; no admin rights                            | Data theft, privilege escalation                  |
| Admin (المسؤول / reviewer)     | Bulk approval, audit viewer, company and image admin                     | Target of phishing and token theft                |
| Automated scraper / bot        | High-volume reads                                                        | Free data, denial of service                      |
| Insider with repository access | Reads code, may see CI secrets                                           | Careless or malicious change                      |
| Web tier (Next.js server)      | Holds the API URL and forwards cookies                                   | Compromise turns it into a trusted-looking client |

## Trust boundaries

1. **Browser to web tier.** Cookies are set on the web tier's origin (`server-auth.ts`),
   which calls the API server-to-server.
2. **Web tier to API.** No `Origin` header, no browser cookies beyond what the web tier
   forwards. The API cannot tell this apart from any other server-to-server client.
3. **API to PostgreSQL.** Parameterised queries only; the database is not exposed.
4. **CI to repository and registry.** Tokens live in GitHub secrets; nothing in the
   application reaches them.
5. **Build-time scripts to third-party image hosts.** Out of the request path.

The consequence of boundary 2 is the design constraint for CSRF: the API cannot require
proof of browser origin from the web tier, so it requires it only from requests that
carry browser cookies _and_ browser origin headers. See "CSRF" below.

## STRIDE, by component

| Threat                 | Component            | Scenario                                                                             | Control                                                                                                          | Residual                                                                                 |
| ---------------------- | -------------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Spoofing               | `POST /auth/login`   | Credential stuffing with a leaked password list                                      | Argon2id (19 MiB, 2 passes), 10 login attempts/minute per client, edge ceiling in front, uniform 401 body        | No account lockout and no MFA: a slow, distributed attempt list would succeed            |
| Spoofing               | Access tokens        | Forged or `alg: none` token                                                          | HS256 with a server-only secret, algorithm pinned in `JwtAuthGuard`, secret length enforced at boot (`env.ts`)   | Secret rotation is manual                                                                |
| Spoofing               | Refresh cookie       | Stolen cookie replayed                                                               | HttpOnly, Secure, SameSite=Lax, Path=/auth, rotation on every use, reuse revokes the family                      | A stolen cookie used before rotation is indistinguishable from the user                  |
| Tampering              | Request body / query | Mass assignment, unexpected fields                                                   | `ValidationPipe` with `whitelist` + `forbidNonWhitelisted`; DTO per route                                        | -                                                                                        |
| Tampering              | SQL                  | Injection through filters                                                            | Parameterised queries everywhere; fuzz and injection probes in `test/security.spec.ts`                           | -                                                                                        |
| Tampering              | Catalog data         | Fake or unsourced values                                                             | Data rules: every row carries `source_id` and `verification_status`; dataset gates in CI                         | Human review is the last line                                                            |
| Repudiation            | Admin actions        | "I did not approve that"                                                             | `admin_audit` records actor, action, target, timestamp; audit viewer in the admin UI                             | Audit rows are only as good as the actor's token being theirs                            |
| Information disclosure | Error responses      | Stack traces, SQL, file paths                                                        | One error shape (`common/error.filter.ts`); unexpected errors are logged, never returned                         | -                                                                                        |
| Information disclosure | Logs                 | Passwords, tokens, cookies in log lines                                              | `REDACT_PATHS` in `common/logger.ts`; query strings stripped by `stripQuery`                                     | A new log call can bypass redaction if it logs a raw object                              |
| Information disclosure | CORS                 | Another site reading authenticated responses                                         | Explicit allowlist, no wildcard, unknown origin refused with 403 (`security/cors.middleware.ts`)                 | A misconfigured `WEB_ORIGIN` widens the allowlist; the config is validated, not reviewed |
| Denial of service      | Any route            | Flood from one address or a botnet                                                   | Edge ceiling 100/min per IP; per-client bucket 60/min; per-route 10/min and 5/min; bounded counter memory        | Distributed flood: the edge counter is per instance and per IP                           |
| Denial of service      | Rate-limit store     | Redis down                                                                           | Store-error policy: open for public reads, closed (503) for `/auth/*`; the edge limiter needs no store at all    | Redis outage still removes the shared per-client bucket                                  |
| Elevation of privilege | Admin routes         | A user token reaching admin handlers                                                 | `RolesGuard` on every admin route, 403 for a non-admin token                                                     | Role assignment is an admin action; it is audited                                        |
| Elevation of privilege | CSRF                 | A third-party page makes the victim's browser POST `/auth/refresh` or `/auth/logout` | Same-origin check plus signed double-submit token on cookie-authenticated writes (`security/csrf.middleware.ts`) | Token is not session-bound; a compromised sibling origin on the allowlist is trusted     |
| Elevation of privilege | Media upload         | Polyglot or oversized file                                                           | Size limit before buffering (`MEDIA_MAX_BYTES`), format sniffing in `media-formats.spec.ts`                      | No malware scanning                                                                      |

## CSRF: what is protected and what is not

Protected: any unsafe method (`POST`, `PUT`, `PATCH`, `DELETE`) that carries the refresh
cookie. The request must come from an allowlisted origin (`Origin`, else `Sec-Fetch-Site`,
else `Referer`) and must echo the signed `gap_csrf` cookie in `X-CSRF-Token`.

Not protected, on purpose:

- Requests with no browser origin evidence at all. A non-browser client cannot be made to
  replay a victim's cookies, and the web tier's own server-to-server calls send no
  `Origin`. Demanding a token there would break the only client the API has today and
  would protect nothing.
- Bearer-token requests. The browser does not attach an `Authorization` header on its own,
  so there is nothing to forge.

## Assumptions and open items

- **Assumed**: TLS terminates in front of the API and HSTS is served end to end. helmet
  sets HSTS; nothing in the repository proves the deployment is https-only.
- **Assumed**: the database is not reachable from the internet.
- **Open**: no alerting on repeated 429s, failed logins or admin bulk actions. The events
  are logged with a request id; nobody is paged.
- **Open**: no MFA for admin accounts.
- **Open**: the edge rate-limit counter is per process; horizontal scaling multiplies it.
- **Open**: log retention and shipping are an ops decision, not implemented here.

## Review triggers

Re-read this model when any of these change: a new public write route, a new cookie, a new
third-party origin, the auth flow, the admin surface, or the deployment topology.
