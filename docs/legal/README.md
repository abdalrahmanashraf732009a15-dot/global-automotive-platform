# Legal documents — drafts, not published policy

This folder holds the four documents a platform of this kind needs before it accepts the public:
terms of service, a privacy policy, a cookie policy and a data-deletion page. Each exists in English
and in Arabic. **All four are drafts.** None of them is legal advice, none has been reviewed by a
lawyer, and none is what the site currently publishes.

What the site publishes today is the copy in `apps/web/messages/en.json` and `ar.json` under
`pages.privacy` and `pages.terms`, served at `/privacy` and `/terms`. Those two pages stay the only
published statement until these drafts are reviewed, filled in and translated into the same message
files. A markdown file in this folder changes nothing a visitor sees.

| Document         | English                                          | Arabic                                           | Status | Page it will become                                 |
| ---------------- | ------------------------------------------------ | ------------------------------------------------ | ------ | --------------------------------------------------- |
| Terms of Service | [terms-of-service.en.md](terms-of-service.en.md) | [terms-of-service.ar.md](terms-of-service.ar.md) | DRAFT  | `/terms`                                            |
| Privacy Policy   | [privacy-policy.en.md](privacy-policy.en.md)     | [privacy-policy.ar.md](privacy-policy.ar.md)     | DRAFT  | `/privacy`                                          |
| Cookie Policy    | [cookie-policy.en.md](cookie-policy.en.md)       | [cookie-policy.ar.md](cookie-policy.ar.md)       | DRAFT  | a new `/cookies` page, linked from `/privacy`       |
| Data Deletion    | [data-deletion.en.md](data-deletion.en.md)       | [data-deletion.ar.md](data-deletion.ar.md)       | DRAFT  | a new `/data-deletion` page, linked from `/privacy` |

Written on 2026-12-14 against branch `feat/m2-wp18-legal`, base `d4c53ff1`. When the code changes what
a document says, the document changes in the same pull request that changes the code.

## The banner rule

Every one of the eight files opens with a banner that says, in the file's own language, that it is a
**draft**, that it is **not legal advice**, that it needs a **lawyer's review**, and the date it was
drafted. `tools/legal/check-legal.mjs` refuses a file without it, and refuses a document that exists
in one language only. The check runs in the `quality` CI job as `pnpm check:legal`.

## What has to happen before any of this is published

1. **A private contact address exists.** The product's only contact route today is the project's
   public issue tracker, which is not a channel for a deletion request or a legal notice. Fill
   `CONTACT_EMAIL` and add the route to the site.
2. **The operator's identity is filled in:** `OPERATOR_LEGAL_NAME`, `REGISTRATION_NUMBER`,
   `REGISTERED_ADDRESS`.
3. **A lawyer reviews all four documents** in both languages. The owner is the person who arranges
   that review and signs off; see D13 in [../architecture/decisions.md](../architecture/decisions.md).
4. **Every `[[OWNER_DECISION: …]]` is answered.** They are the questions only the owner can answer:
   governing law and dispute route, liability cap, the legal basis per jurisdiction, retention
   periods for sessions, accounts, audit entries and logs, the response period for a data request,
   identity checks, minimum age, international transfers, breach-notification route, backup
   retention, and the browser-help links in the cookie policy.
5. **`HOSTING_PROVIDER`, `LOG_RETENTION`, `HOST_LOG_RETENTION`, `SESSION_RETENTION`,
   `ACCOUNT_RETENTION`, `AUDIT_RETENTION` are filled** from the deployment that actually runs, not
   from an assumption about it.
6. **The published copy is updated from these drafts**, not alongside them: `/privacy` today says
   one cookie is used, and the site sets three (`gap_access`, `gap_rt` and the language cookie
   `NEXT_LOCALE`). That sentence is corrected in the same change that publishes the cookie policy.

## Placeholders, and who fills them

| Placeholder           | Meaning                                                        | Filled by              |
| --------------------- | -------------------------------------------------------------- | ---------------------- |
| `OPERATOR_LEGAL_NAME` | The legal person or company that operates the site             | Owner                  |
| `REGISTRATION_NUMBER` | Commercial register or equivalent, if one exists               | Owner                  |
| `REGISTERED_ADDRESS`  | Registered address for legal notices                           | Owner                  |
| `CONTACT_EMAIL`       | Private address for legal notices, data requests and takedowns | Owner                  |
| `HOSTING_PROVIDER`    | Who hosts the web app, the API and the database                | Owner                  |
| `LOG_RETENTION`       | How long the API's request log is kept                         | Owner                  |
| `HOST_LOG_RETENTION`  | How long the host's access log is kept                         | Owner                  |
| `SESSION_RETENTION`   | How long a revoked session row is kept                         | Owner                  |
| `ACCOUNT_RETENTION`   | How long a closed account row is kept                          | Owner                  |
| `AUDIT_RETENTION`     | How long an audit entry is kept                                | Owner                  |
| `OWNER_DECISION: …`   | A policy question with the options named in the text           | Owner, with the lawyer |

## What the drafts say about the product, and why they can

The documents describe the product as it is on the branch they were written against, not as the
roadmap describes it. The rule each one follows:

- **Only what the code does.** No checkout, no cart, no payment, no public account, no favourites,
  no community, no email and no analytics are described as absent, because that is what the code
  shows. The database schema does hold tables for accounts, favourites, builds, community, orders and
  payments; no running feature writes to them, and the privacy policy says exactly that.
- **Only what the data holds.** A price is the source's own figure in the source's own currency, and
  the site converts nothing. A specification the source does not state is shown as unavailable.
- **A missing feature is named as missing.** Self-service account deletion is "planned, not yet
  available" in the data-deletion document, because no `DELETE` route exists.

## Open technical items found while writing these drafts

These are recorded here so they are not lost. None of them is fixed by this folder, because a legal
document must not change the product it describes.

1. **The API's request log serialises the request's `authorization` and `cookie` headers, and the
   response's `set-cookie` header** (`apps/api/src/common/logger.ts`, `httpLogger`). Session tokens
   can therefore reach the process log. This needs redaction before the log is treated as an
   operational record, and before the privacy policy states a log-retention period.
2. **No private contact channel exists**; `/contact` points at the public issue tracker.
3. **No mail transport exists**, so a deletion request cannot be acknowledged by email and a
   password reset cannot be sent. Any account feature needs both first.
4. **`/privacy` understates the cookies**: the published copy says one cookie. The site sets two
   session cookies for a staff sign-in and a `NEXT_LOCALE` session cookie when a visitor switches
   language, so the copy needs all three before the cookie policy is published.
5. **The privacy policy's retention rows are placeholders** until the owner states the periods; the
   audit trail is append-only by design, so a deletion cannot reach it.

## Running the check

```bash
pnpm check:legal        # the gate CI runs
node tools/legal/check-legal.mjs --self-test   # the gate's own negative tests
```

The gate reads `docs/legal/`, needs no dependency beyond Node's standard library, and fails on: a
missing document, a document present in one language only, a missing or malformed draft banner, a
banner with no date, and an index row that does not link a file on disk.
