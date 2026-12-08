# Password reset

Owner decision, 2026-12-08 (the requirement list this document answers):

- a single-use reset link with a limited lifetime;
- the link stops working once it has been used;
- the public answer never says whether an email address has an account;
- every existing session of the account is invalidated after the password changes;
- the whole flow is tested, including expiry and reuse;
- public registration stays closed until the review of the account lifecycle, recovery,
  security and sending is complete;
- MFA is deferred to phase two.

## Owner decisions after the first draft (12:40, 2026-12-08)

- **Email provider: keep the outbox.** No external mail provider is added and no credential is
  used before a separate decision of his. So `EMAIL_TRANSPORT` stays `outbox` here, and the http
  transport ships unused until he names a provider.
- **Registration stays closed, and one successful send is not the criterion.** It does not open
  until the review of the account lifecycle, recovery, security and sending is complete.
- **#126 stays a Draft and waits for #124.** When #124 lands: resolve the migration numbering,
  regenerate `db:types` and `openapi.json`, and tie immediate session invalidation to the
  approved implementation rather than the inline revocation here.
  **Done 2026-12-09, still Draft:** the branch is rebased onto #124's head `00d1979e`, its
  migration is renumbered `0020`, `db:types` and `openapi.json` are regenerated, and the
  confirm transaction calls `revokeSessionsNow`. #124 itself is still open and unmerged, so the
  blocker is narrower but not gone: what remains is #124 landing and the owner's approval.
- **Nothing merges without his explicit approval.**

## The two routes

| Route                               | Answer                                                                                              |
| ----------------------------------- | --------------------------------------------------------------------------------------------------- |
| `POST /auth/password-reset/request` | `202 {"status":"accepted"}` for every well-formed address, with an account or without.              |
| `POST /auth/password-reset/confirm` | `204` and the link is spent. Any bad token - unknown, used, expired - is `400 RESET_TOKEN_INVALID`. |

Both are throttled with the auth limit (`AUTH_RATE_LIMIT_PER_MINUTE`, 10 per minute per client
address), the same limit `/auth/login` uses.

The web side is two pages, `/[locale]/forgot-password` and `/[locale]/reset-password?token=...`,
with proxy route handlers under `/api/auth/password-reset/*` that require the
`X-Requested-With` CSRF header exactly like the login proxy.

## The token

- 32 random bytes, base64url in the link, SHA-256 in the table. The token itself is never
  stored, and never logged: the outbox transport logs the recipient and the subject only.
- One live link per account. Asking again marks every earlier open link used, so a mailbox
  full of old links holds at most one that works.
- Lifetime: `PASSWORD_RESET_TTL_MINUTES`, default 30, allowed 1 to 1440.
- Spending a link is one transaction: the token row is locked (`FOR UPDATE`), the expiry and
  the `used_at` flag are checked, the password hash is replaced, every open link of the
  account is marked used, and the sessions are revoked. Two requests with the same token
  cannot both win: the second one finds `used_at` set.

## Not revealing which addresses have an account

- The request route returns the same status and the same body for an address with an account,
  an address with none, a suspended account and a deleted account. Only an existing, active
  account gets a link.
- A suspended or deleted account is treated exactly like an unknown address: no token row, no
  email, same `202`.
- Every failure on confirm collapses into one 400 with one code, so a token cannot be probed
  to learn whether it ever existed.

**Known residual channel: response time.** A request for a real account also waits for the
mail provider, so it takes longer than a request for an address with no account. The body and
the status never differ, but a patient caller could measure the difference. Closing it needs
the send moved off the request path (a queue with a worker), which is more machinery than this
stage needs; it is written here so the gap is not mistaken for something that was solved. The
same reasoning is why the mail failure is caught and logged instead of returned: an error would
answer the question the response must not answer.

## Session invalidation after the change

The confirm transaction calls `revokeSessionsNow(client, row.user_id)` from
`apps/api/src/auth/session-security.ts`, inside the same transaction that replaces the password
hash. That revokes every live `auth_sessions` row of the account **and** raises
`users.session_epoch`, and the auth guard refuses any access token whose `ep` claim no longer
matches. So the reset ends the refresh sessions and the access tokens together, at once; it
does not leave a 15-minute window.

The branch is based on `feat/phase1-markets-ops-limits` (PR #124), where the epoch column and
the guard exist, and its migration is `0020_password_reset_tokens` so it no longer collides
with `0006_catalogue_thin_rows`. Earlier revisions of this document described the inline
`UPDATE auth_sessions ...` and a 15-minute window; that was true of the branch cut from
`main` and is not true of this one.

Measured on the running stack (2026-12-09, API on :4000, PostgreSQL 16.2, migration 0020):

```
session A issued, GET /users/me -> 200, users.session_epoch = 0
POST /auth/password-reset/request  -> 202 {"status":"accepted"}   (same body for an unknown address)
POST /auth/password-reset/confirm  -> 204 in 30 ms
GET /users/me with session A       -> 401 SESSION_REVOKED         users.session_epoch = 1
live refresh sessions for the user -> 0
the same link a second time        -> 400 RESET_TOKEN_INVALID
sign in with the new password      -> 200 ; with the old one -> 401

## Email transport

`EmailTransport` (`apps/api/src/notifications/email/email.types.ts`) is the seam:

- `outbox` (default): appends each message as one JSON line to `EMAIL_OUTBOX_DIR/outbox.jsonl`
  and logs the recipient and subject. It opens no socket, so the API tests and a laptop with no
  mail provider both work. **Refused in production** - the API will not boot with it, because
  the server would answer "accepted" while the link sat in a file.
- `http`: posts `{ from, to: [...], subject, text }` with `Authorization: Bearer <key>` to
  `EMAIL_PROVIDER_URL`, and throws on a non-2xx answer or a timeout. That body is the shape
  Resend and several other providers accept; a provider with a different shape gets its own
  class in the same directory and nothing else changes.

The reset email is plain text, in the account's language (`users.locale_code`, Arabic unless
it is `en`), and carries the link and the lifetime.

### Environment variables for a real provider

| Variable                     | Required with `EMAIL_TRANSPORT=http` | Meaning                                                  |
| ---------------------------- | ------------------------------------ | -------------------------------------------------------- |
| `EMAIL_TRANSPORT`            | yes (`http`)                         | `outbox` or `http`; anything else refuses to load        |
| `EMAIL_FROM`                 | yes                                  | the From: line, e.g. `YOUR CAR <no-reply@yourdomain>`    |
| `EMAIL_PROVIDER_URL`         | yes                                  | the provider's send endpoint                             |
| `EMAIL_PROVIDER_API_KEY`     | yes                                  | sent as `Authorization: Bearer ...`                      |
| `EMAIL_SEND_TIMEOUT_MS`      | no (default 5000)                    | give up on the provider after this                       |
| `EMAIL_OUTBOX_DIR`           | no (default `.email-outbox`)         | outbox transport only                                    |
| `PASSWORD_RESET_TTL_MINUTES` | no (default 30)                      | link lifetime, 1 to 1440                                 |
| `PASSWORD_RESET_URL_BASE`    | no (default: first `WEB_ORIGIN`)     | base of the link; the path is `/<locale>/reset-password` |

The boot check (`assertAccountEmailConfig` in `apps/api/src/config/env.ts`) names every missing
variable at once instead of failing one restart at a time. The provider has not been chosen by
the owner, so no real message has been sent from this branch: the http transport is proven
against a local stub server in `apps/api/test/password-reset.spec.ts` and
`apps/api/test/email-config.spec.ts`, and the first real send is the step that opens
registration.

## Public registration

There is no signup route in this build, and `PUBLIC_REGISTRATION_ENABLED=true` refuses the boot
(`assertAccountEmailConfig`) with the reason: the flow does not exist, and registration is
closed by decision, not by a missing switch.

The owner's criterion (12:40, 2026-12-08) is that registration does not open until the review of
the account lifecycle, recovery, security and sending is complete. A single successful send is
explicitly not sufficient. What has to exist before the switch can be turned on, in this order:

1. a signup route that creates the account in `pending` and sends a verification email;
2. a verification route that sets `users.email_verified_at` and activates the account;
3. an activation path an operator can use when the email never arrives;
4. a written review of the account lifecycle, recovery, security and sending, with its findings
   closed or accepted;
5. a provider chosen by the owner and one real message received through it;
6. only then, `PUBLIC_REGISTRATION_ENABLED=true`.

MFA is not part of any of this; the owner deferred it to phase two.

## Evidence (commands run on this branch)

```
pnpm --filter @gap/api test         15 suites, 132 passed, 1 skipped, coverage gate 80% met
pnpm --filter @gap/web build        compiled, 24 routes
node check-bundle-budget.mjs        24 routes within baseline + 8 kB
playwright chromium e2e             35 passed (public 9, lod-policy 14, password-reset 5,
                                    admin 3, studio-fallback 1, studio-launch-gate 3)
pnpm --filter @gap/api typecheck    clean
pnpm --filter @gap/web typecheck    clean
pnpm --filter @gap/db db:types      regenerated (65 tables); committed
pnpm --filter @gap/api openapi      regenerated docs/api/openapi.json; committed
node tools/i18n/check-bidi.mjs      ok (2 message files)
node --test apps/web/scripts/messages-placeholders.test.mjs \
            apps/web/scripts/messages-render.test.mjs   7 passed
```

Not run, and why:

- `e2e/studio.spec.ts` (the 3D WebGL test): it did not finish inside the 95 second command limit
  in this environment. The other seven studio and admin specs passed.
- The WebKit project: `playwright install webkit` downloads the browser, but the sandbox has no
  root and the host is missing `libgtk-4.so.1`, `libevent-2.1.so.7`, `libgstcodecparsers-1.0.so.0`
  and `libavif.so.13`, so the browser cannot launch here. CI's `--with-deps` installs them on the
  runner.

The e2e run earned its place: the first pass showed the new pages rendering raw message keys
(`passwordReset.sent`) because `/[locale]/layout.tsx` hands only the `cars` and `admin`
namespaces to client components. `passwordReset` is now in that list, and the pages show their
Arabic and English text.
