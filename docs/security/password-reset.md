# Password reset

Owner order, 2026-12-26: a reset link is single-use, expires in 30 minutes, and the account's
old sessions end when the password changes. This document states what was built, what it
does not claim, and what a deployment has to do.

## The flow

1. `POST /api/v1/auth/password-reset/request {email}` → always `202 {"status":"accepted"}`.
   An active account gets a 32-byte random token, the link is mailed, and any earlier open
   link of that account is retired. An unknown, suspended or deleted address, and a request
   over either hourly budget, return the same answer and write nothing.
2. `POST /api/v1/auth/password-reset/confirm {token, password}` → `204`, or
   `400 {"code":"RESET_TOKEN_INVALID"}` for an unknown, spent or expired token, in one
   transaction: the token row is locked, the password hash replaced, every open link of the
   account spent, and the account's sessions and access tokens ended.

## The token

| Property | Value |
| --- | --- |
| Entropy | 32 random bytes (256 bits), base64url in the link |
| At rest | SHA-256 hex only (`password_reset_tokens.token_hash`, `char(64)`, hex check constraint) |
| Lifetime | `PASSWORD_RESET_TTL_MINUTES`, default 30 |
| Uses | one; `used_at` is set in the transaction that changes the password |
| Superseded | a new request marks the account's open links used before inserting its own |

A spent, expired or unknown token is indistinguishable in the answer. The link is never
written to a log: the transports log the recipient and the subject only.

## Ending the old sessions

`users.session_epoch` is a counter. The access token carries the epoch it was minted under
(`auth.service.ts`), and `jwt-auth.guard.ts` compares it with the account's on every
authenticated request. `auth/session-security.ts` raises the epoch and revokes the account's
refresh rows inside the reset transaction.

Consequence: after a reset, an access token issued before it is refused on its next request,
not after its 15 minutes, and a refresh token issued before it is already revoked. Tokens
minted before this field existed carry no epoch and are read as 0, which is every account's
starting value, so deploying it signs nobody out.

## Rate limits

Two hourly budgets on the request route, on top of the existing per-client auth throttle
(`AUTH_THROTTLE`, 10/minute):

* per address, keyed on `sha256(lower(trim(email)))`, default 3/hour;
* per client IP, default 10/hour.

The digest is a **rate-limit key, not anonymisation**: it is stable, so the same address
lands in the same bucket, and anyone holding a candidate address can compute it. It exists
so the counter never holds the address itself. Nothing in this document should be read as
claiming the digest protects anyone's privacy.

A refusal is silent — the same `202` — because a different answer would say the address
exists.

## What is deliberately not here

* **No public registration.** This flow serves the accounts that exist. Opening sign-up
  needs its own decision (and a delete/export/retention decision first).
* **No MFA.** Deferred to phase two by the owner.
* **No HTML email, no tracking pixel, no click wrapper.** The message is plain text with the
  link, so there is nothing to rewrite and nothing to record about the click.
* **No queue.** The send is on the request path, so an address with an account takes longer
  than one without. Body, status and headers are identical; the timing difference is the one
  residual channel and is stated here rather than hidden.

## Deployment

Environment: `PASSWORD_RESET_TTL_MINUTES`, `PASSWORD_RESET_URL_BASE`,
`PASSWORD_RESET_PER_EMAIL_PER_HOUR`, `PASSWORD_RESET_PER_IP_PER_HOUR`, `EMAIL_TRANSPORT`,
`EMAIL_FROM`, `EMAIL_PROVIDER_URL`, `EMAIL_PROVIDER_API_KEY`, `EMAIL_SEND_TIMEOUT_MS`,
`EMAIL_OUTBOX_DIR`.

A production process refuses to boot unless `EMAIL_TRANSPORT=http` with all three provider
variables set (`config/email-guard.ts`); outside production the outbox transport writes each
message to `EMAIL_OUTBOX_DIR`, which is outside the repository and never committed.

The migration is `0055_password_reset_tokens.sql`: one table, two indexes, and the
`users.session_epoch` column. It is additive and its rollback is a drop of that table plus
the column; the only thing lost is pending links, which are single-use and 30 minutes old at
most. It is not applied to production without a backup, a window, and the reviewer's word.
