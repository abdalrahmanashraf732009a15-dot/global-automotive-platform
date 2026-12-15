> **DRAFT — NOT LEGAL ADVICE.** Drafted 2026-12-14 from the code and data on branch
> `feat/m2-wp18-legal` (base `c85f092d`). It has not been reviewed by a lawyer and must not be
> published as it stands. Every `[[PLACEHOLDER]]` has to be filled by the owner first; the list is
> in [README.md](README.md). The Arabic version is [privacy-policy.ar.md](privacy-policy.ar.md).

# Privacy Policy — VISION

Version: draft 0.1 · Date: 2026-12-14 · Controller: `[[OPERATOR_LEGAL_NAME]]`

## 1. Scope

This policy covers the VISION website: the car catalogue, the 3D studio, the dealer and workshop
directories, and the staff tools behind them. It describes what is actually stored today. Where a
capability is planned but not running, it says so instead of describing it as if it existed.

## 2. What a visitor's use of the site stores

**The site asks a visitor for nothing and stores nothing that identifies them.** There is no
registration form, no contact form, no newsletter, no comment box and no upload for visitors. The only
cookie a visitor can receive is the language one, and only after switching language (see the
[cookie policy](cookie-policy.en.md)).

Three things exist at the infrastructure level, and they are the whole list:

| What                                        | Why it exists                                                                                                                                              | Where it lives                                                                                                                                                 |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A short-lived request counter per client    | Rate limiting, so one client cannot drain the API for everyone. The key is the signed-in account when a token verifies, otherwise the client's IP address. | In the API process's memory, or in Redis when the deployment configures it. The counter expires on its own; it is not a profile and is not joined to anything. |
| Request log lines                           | Operating and securing the service: method, path without the query string, status, request id, and the request's headers.                                  | The API's process log on the operator's host, retained `[[LOG_RETENTION]]`.                                                                                    |
| Standard web-server and hosting access logs | Security and operations, kept by the operator's hosting provider under its own terms.                                                                      | The hosting provider, retained `[[HOST_LOG_RETENTION]]`.                                                                                                       |

We do not build a profile of a visitor, do not sell data, do not share data with advertisers, and do
not run analytics, pixels, heatmaps, A/B tools or session recording.

## 3. Account data (staff and administrators only)

The only accounts that exist today are internal ones used to publish and moderate catalogue data.
The public sign-in page at `/sign-in` says on itself that accounts are not open, and its fields are
disabled. For each internal account the database holds:

- the **email address**, used as the sign-in identifier;
- a **password hash** (Argon2); the password itself is never stored;
- the account **status** and **roles** (`user`, `moderator`, `admin`);
- the **locale** preference, if set, and the **last sign-in time**;
- **creation and update timestamps**.

A sign-in creates a session record: the session family, a **SHA-256 hash of the refresh token**
(never the token itself), its **expiry** (30 days, rotated on use), the **user agent string** of the
browser that signed in, and creation and revocation times. Signing out revokes the session.

Administrative actions are written to an audit trail with the acting account, the action, the target
and the **IP address** of the request, so that a change to published data can be attributed. An image
upload records a **truncated hash of the IP address** rather than the address itself, and the image
is stripped of all metadata, including EXIF and GPS, before it is stored.

## 4. What the site does not collect today

- No visitor accounts, names, email addresses, phone numbers or postal addresses.
- No favourites, garage, saved builds or compare history stored on our side. The compare board keeps
  its selection in the page and its URL, and nothing is written to the browser's storage.
- No community posts, comments, likes or follows: the community module has no routes.
- No orders, carts or payments: there is no checkout anywhere in the product.
- No location data, no device fingerprints, no advertising identifiers.
- No email is sent by the platform today: there is no mail transport in the code, so no
  confirmation, notification or marketing message is sent.

The database schema does contain tables for accounts, profiles, favourites, builds, community,
orders and payments. They belong to later phases and no running feature writes to them, so they hold
no personal data today. Each one is switched on, with a policy update, only when the feature ships.

## 5. Cookies

Three first-party cookies exist: two belong to a staff sign-in, and one remembers a language you
chose. The [cookie policy](cookie-policy.en.md) lists them, their lifetime and their flags.

## 6. Third parties

- Fonts, images and icons are served from the site itself, so opening a page does not call a
  third-party font, image or script host.
- The catalogue's specifications come from the sources cited on each record; a source is a document
  we read, not a service that receives visitor data.
- Hosting, database and (when configured) the rate-limit store are operated for us by
  `[[HOSTING_PROVIDER]]`, which processes the data above on our instructions.
- We do not transfer personal data to anyone else, except where the law requires it.

## 7. Why we process it, and on what basis

- **Operating the staff accounts** and the audit trail: to run and protect the service, and to be
  able to show who changed published data. `[[OWNER_DECISION: legal basis per jurisdiction]]`
- **Rate limiting and request logs:** the operator's legitimate interest in keeping the service
  available and secure.
- **Answering a request you send us:** to handle it, and to keep a record of having handled it.

We do not use any of it for advertising, profiling or automated decision-making.

## 8. How long it is kept

| Data                    | Retention                                                                                                              |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Session records         | 30 days from issue, or until revoked or rotated out; revoked rows are kept `[[SESSION_RETENTION]]` for the audit trail |
| Account record          | While the account exists, then `[[ACCOUNT_RETENTION]]`                                                                 |
| Audit trail             | `[[AUDIT_RETENTION]]`; the table refuses `UPDATE` and `DELETE` by design, so a correction is a new row                 |
| Request and access logs | `[[LOG_RETENTION]]`                                                                                                    |
| Rate-limit counters     | Seconds to minutes; they expire on their own                                                                           |

## 9. Your rights

You can ask us to tell you what we hold about you, to correct it, to delete it, or to stop
processing it, and you can object to a processing based on legitimate interest. Write to
`[[CONTACT_EMAIL]]`; the [data deletion](data-deletion.en.md) document describes the deletion route
and what it can and cannot remove today. You also have the right to complain to your data-protection
authority. `[[OWNER_DECISION: response period and identity checks]]`

Because visitors have no accounts, a visitor request today would concern only the log lines above,
which are not tied to a name.

## 10. Children

The site is a car catalogue and is not directed at children. It collects nothing from a visitor, so
it collects nothing from a child either. `[[OWNER_DECISION: minimum age once accounts exist]]`

## 11. International transfers

`[[OWNER_DECISION: where the host and database sit, and the transfer basis if data leaves the user's country]]`

## 12. Security

Passwords are hashed with Argon2. Session tokens live in `HttpOnly`, `SameSite=Lax` cookies and are
marked `Secure` in production; the refresh token is stored only as a hash and is rotated on every
use, and a rotated-out token revokes its whole family. State-changing requests require a custom
header that a cross-site form cannot set. Uploaded images are stripped of metadata. Access to the
administrative area is role-gated on the server.

No system is perfectly secure. If a breach affects personal data, we notify the affected people and
the competent authority as the law requires. `[[OWNER_DECISION: breach notification contact and deadline]]`

## 13. Changes to this policy

A change is published with a new date, and a change that widens what is collected is announced
before it runs, not after. The version and date at the top identify the version in force.

## 14. Where each statement in this draft comes from

This section is not part of the published policy. It records the code each claim rests on.

| Claim                                      | Evidence in this repository                                                                                                                                        |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| No registration or visitor form            | `apps/api/src/auth/auth.controller.ts` (login, refresh, logout only); no route in `apps/api/src` writes a visitor record                                           |
| No analytics or third-party scripts        | No analytics package in `apps/web/package.json`; fonts are local (`docs/licenses/fonts.json`)                                                                      |
| Two session cookies, plus the language one | `apps/web/src/lib/server-auth.ts` (`gap_access`, `gap_rt`), `apps/api/src/auth/auth.controller.ts` (`gap_rt`), and `NEXT_LOCALE` from `apps/web/src/middleware.ts` |
| Nothing in browser storage                 | No `localStorage` or `sessionStorage` call in `apps/web/src`                                                                                                       |
| Argon2 password hash                       | `apps/api/src/auth/auth.service.ts` (`argon2.verify`)                                                                                                              |
| Refresh token stored as a SHA-256 hash     | `packages/db/migrations/0002_auth_sessions_and_roles.sql` (`token_hash char(64) UNIQUE`)                                                                           |
| 30-day refresh, rotated, family revoked    | `apps/api/src/config/env.ts` (`refreshTtlDays: 30`); `docs/web-auth.md` §"Refresh rotation"                                                                        |
| User agent and IP in the audit path        | `packages/db/migrations/0002_auth_sessions_and_roles.sql` (`user_agent`); `apps/api/src/admin/*.controller.ts` (`req.ip`)                                          |
| IP hashed for uploads                      | `apps/api/src/media/media-upload.service.ts` (`ipHash`)                                                                                                            |
| Metadata stripped from uploads             | `apps/api/src/media/image-processing.ts` (comment on EXIF/GPS stripping)                                                                                           |
| Rate-limit key is account or IP            | `apps/api/src/common/throttle.guard.ts` (class comment)                                                                                                            |
| Request log fields                         | `apps/api/src/common/logger.ts` (`httpLogger`)                                                                                                                     |
| Audit trail is append-only                 | `packages/db/migrations/0010_schema_hardening.sql` (`verification_audit` triggers)                                                                                 |
| No mail transport                          | No mailer dependency in `apps/api/package.json`; no outbox table in `packages/db/migrations/`                                                                      |
| Community module has no routes             | `apps/api/src/community/community.module.ts` only                                                                                                                  |
