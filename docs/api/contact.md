# Contact API and account identities (M2 WP15)

The contact form on `/contact` writes through this API. Until WP15 the page only
pointed at the project issue tracker; there was no route that accepted a message, and
nothing stored one.

Both tables come from `packages/db/migrations/0014_contact_users.sql`; the plan for that
migration (What / Why / Dependencies / Rollback / Estimated rows / Tested on) is in the
pull request that carries it, as order 016 requires.

## Endpoints

| Method | Path          | Roles | Purpose                                         |
| ------ | ------------- | ----- | ----------------------------------------------- |
| POST   | /contact      | —     | Submit a message from the public form           |
| GET    | /contact/:id  | admin | Read one message back                           |
| POST   | /accounts     | admin | Create an account identity (email and/or phone) |
| GET    | /accounts/:id | admin | Read one account back                           |

`POST /contact` is the only public write route in the API, and it is rate limited:
`CONTACT_RATE_LIMIT_PER_MINUTE`, default **5** per minute per client (the signed-in user
when a bearer token verifies, otherwise the client address — the same tracker every
route uses). Exceeding it answers `429 RATE_LIMITED`.

The two account routes are staff-only on purpose. The owner's stage-1 scope keeps
registration closed, so no route here lets a visitor create an account for themselves.
Opening public sign-up is a product decision, and when it is made it is a change to the
guard on `AccountsController` plus its own rate limit.

## POST /contact

```bash
curl -X POST http://localhost:4000/contact \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Ahmed Ashraf",
    "email": "ahmed@example.com",
    "subject": "Price missing on a model page",
    "body": "The 2021 Corolla page shows no price."
  }'
```

Response `201`:

```json
{ "id": "<uuid>", "status": "new", "createdAt": "2026-12-14T12:39:57.696Z" }
```

Validation (`400 VALIDATION_FAILED`, with `details` naming each field):

| Field     | Rule                                               |
| --------- | -------------------------------------------------- |
| `name`    | required, trimmed, 1–120 characters                |
| `email`   | required, an email address, at most 320 characters |
| `subject` | optional, trimmed, at most 160 characters          |
| `body`    | required, trimmed, 1–4000 characters               |

The body is trimmed before it is validated, so a message of only spaces is a `400` and
never reaches the table's own check. The address is lower-cased on the way in: the table
refuses an upper-case address, because `Ahmed@Example.com` and `ahmed@example.com` are
the same person to everyone except a string comparison. An unknown field is refused
rather than ignored (`forbidNonWhitelisted`).

Nothing is returned that a sender could use to read anyone else's message: the response
carries the new row's id and status only.

## GET /contact/:id

`admin` only — the message carries the sender's address and words.

```bash
curl -H "Authorization: Bearer $TOKEN" http://localhost:4000/contact/<uuid>
```

Response `200`:

```json
{
  "id": "<uuid>",
  "name": "Ahmed Ashraf",
  "email": "ahmed@example.com",
  "subject": "Price missing on a model page",
  "body": "The 2021 Corolla page shows no price.",
  "status": "new",
  "createdAt": "2026-12-14T12:39:57.696Z",
  "handledAt": null,
  "handledBy": null
}
```

Errors: `400` for an id that is not a UUID, `401` unauthenticated, `403` authenticated
without `admin`, `404 CONTACT_MESSAGE_NOT_FOUND`.

There is no route that changes `status` yet: the order lists the create and the read,
and the handling columns are there for the admin screen that follows. A closed message
cannot be written without a handler, which the table enforces rather than the API.

## POST /accounts

```bash
curl -X POST http://localhost:4000/accounts \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{ "email": "owner@example.com", "phone": "+201117968765" }'
```

At least one of `email` / `phone` is required. `phone` is E.164 with the leading plus
(`^\+[1-9][0-9]{7,14}$`). The email is lower-cased before it is stored.

Response `201`:

```json
{
  "id": "<uuid>",
  "email": "owner@example.com",
  "phone": "+201117968765",
  "status": "pending",
  "createdAt": "2026-12-14T12:40:02.118Z"
}
```

Errors: `400 VALIDATION_FAILED` (no identifier, malformed address, phone that is not
E.164), `401`, `403`, `409 ACCOUNT_EXISTS` when the email address or the phone number is
already taken — the message names which one.

`status` is the `account_status` enum the `users` table already uses, so the two cannot
drift in meaning. A new account starts `pending`.

## GET /accounts/:id

`admin` only. `200` returns the same body as the create; `400`, `401`, `403`, `404
ACCOUNT_NOT_FOUND` otherwise.

## Why `user_accounts` and `users` are separate

`users` (from the v1.3.1 baseline) is the login identity: `email` is `NOT NULL`, it
carries the password hash, the roles, the sessions and every foreign key in the schema.
`user_accounts` is the account identity a person is known by, and it exists because the
launch markets sign up with a phone number, which `users` has no column for.

It holds no credential and no role, so a row there cannot grant access to anything. The
two are deliberately **not** joined by a foreign key in this migration: no product path
turns an account into a login yet, and a column nothing reads would be exactly the
invention the order warns about. When registration opens, that link is its own migration
with its own plan.

## Tests

- `apps/api/test/contact.spec.ts` (11 cases): every assertion about what was stored reads
  the row back out of PostgreSQL and compares it with the response, so a service that
  answers correctly and writes the wrong row cannot pass. Covers trimming, lower-casing,
  the null subject, each validation failure, the rate limit, the admin-only read, the
  duplicate email and duplicate phone, and the E.164 rule.
- `apps/api/test/contract.spec.ts` exercises every documented status of all four routes
  against `docs/api/openapi.json`, and fails if any documented response is left
  unexercised.
- `packages/db/tests/constraint_tests.sql` gains 23 cases (110 rows in total, the count in
  `packages/db/src/constraint-test-count.ts`): each table rule is proved to reject the
  data it is meant to reject, and to accept the data it is meant to accept.
