# Email: provider, DNS authentication, and what is still missing

The API sends four transactional messages — welcome, email confirmation, password reset,
contact receipt (`apps/api/src/email/templates/`). This page is how to make them leave the
server: the provider account, the DNS records that authenticate the domain, the variables
the process reads, and the two things that are not built yet.

**Today the API sends nothing.** `EMAIL_PROVIDER` is unset in every environment, so the
transport is `UnconfiguredTransport`: the message is rendered, the send is reported as
`skipped`, and one log line says which purpose it was. Nothing is queued and nothing is
retried. That is a supported state, not a broken one.

## What the owner has to provide

Nothing below can be done from this repository; every item is an account, a secret or a
DNS record that belongs to the owner.

| #   | What                                                                           | Where it comes from                                                                   | Who can do it                                                    |
| --- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| 1   | A provider account on a **free** plan                                          | Resend (free: 100 emails/day, 3 domains) — see the trial warning about SendGrid below | owner                                                            |
| 2   | A **sending domain or subdomain** the project owns, e.g. `mail.vision.example` | the domain's registrar                                                                | owner                                                            |
| 3   | DNS access for that domain (DKIM, SPF, DMARC records)                          | the DNS host (Cloudflare, Route 53, registrar)                                        | owner                                                            |
| 4   | The provider's **API key** for SMTP                                            | provider dashboard → API Keys                                                         | owner, pasted into the secret store, never into chat or the repo |
| 5   | `EMAIL_FROM` — the address messages come from, on the domain from #2           | decision, not a secret                                                                | owner + project manager                                          |

The API key is a secret: it goes into the Instinct secret store through a secure-fill link
and is read by the deployment as `RESEND_API_KEY` (or `SENDGRID_API_KEY`, or
`EMAIL_SMTP_PASSWORD`). It is never committed, never printed, and never logged — the
service logs the message id, not the credentials or the link.

## Choosing a provider

|               | Resend                                                                                                                   | SendGrid (Twilio)                                                                                                 |
| ------------- | ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| Free plan     | Yes: 100 emails/day, 3 custom domains, 30-day log retention                                                              | **No permanent free plan.** New accounts get a 60-day trial at 100 emails/day, then a paid plan from $19.95/month |
| SMTP host     | `smtp.resend.com`                                                                                                        | `smtp.sendgrid.net`                                                                                               |
| Ports         | 465 / 2465 (implicit TLS), 587 / 2587 / 25 (STARTTLS)                                                                    | 465 (implicit TLS), 587 / 25 (STARTTLS)                                                                           |
| SMTP username | `resend`                                                                                                                 | `apikey` (literally that string)                                                                                  |
| SMTP password | the API key                                                                                                              | the API key                                                                                                       |
| Notes         | `X-Entity-Ref-ID` stops Gmail grouping a reset link into an older thread; `Resend-Idempotency-Key` suppresses duplicates | subdomains do not inherit domain authentication; each one is authenticated separately                             |

For this project — free, transactional only, low volume — **Resend's free plan is the one
that stays free**. SendGrid is supported because the order names it, but a trial that ends
after 60 days is not a free tier, and the project does not pay for services.

## Provider setup, step by step

### 1. Resend

1. Create the account and add the domain (or subdomain) in **Domains → Add Domain**.
   Sending from a subdomain keeps the root domain's reputation apart from transactional
   mail, which is what the dashboard recommends.
2. The dashboard shows the exact DNS records for that domain. There are two shapes and the
   dashboard decides which one applies to the domain it created:
   - **TXT + MX** (domains created before August 2026): a DKIM `TXT` at
     `resend._domainkey.<domain>` with the public key, and an `MX` + `SPF` `TXT` pair on the
     `send.<domain>` return-path subdomain.
   - **CNAME** (newer domains): records that point at hosts carrying the same information.
     Copy the host and the value exactly as shown. Do not add the domain to the value: a DNS
     host that appends the zone turns `send` into `send.example.com.example.com` and the check
     never passes.
3. Wait for the dashboard to report the domain **Verified** (usually minutes, up to 48
   hours for DNS propagation).
4. Create an API key with sending permission. That key is both the SMTP password and the
   `RESEND_API_KEY` value.

### 2. SendGrid

1. **Settings → Sender Authentication → Authenticate Your Domain**, enter the root domain
   or the subdomain that appears in the `From` address.
2. Leave **Use automated security** on: SendGrid then maintains SPF and DKIM through
   `CNAME` records (`em####.<domain>`, `s1._domainkey.<domain>`, `s2._domainkey.<domain>`)
   and adds a DMARC `TXT` at `_dmarc.<domain>`.
   With automated security off, the records are an `MX` at `em####.<domain>`, an SPF `TXT`
   `v=spf1 include:sendgrid.net ~all`, a DKIM `TXT` `k=rsa; t=s; p=MIG…` at
   `m1._domainkey.<domain>`, and the same DMARC record.
3. Add every record, then click **Verify**.
4. Create an API key (Settings → API Keys) with **Mail Send** permission. The SMTP username
   is the literal string `apikey`; the password is that key.

## DNS authentication in detail

Three records, three different jobs. A message passes a receiver's checks when **at least
one** of SPF or DKIM passes _and_ aligns with the `From` domain; DMARC is what tells the
receiver what to do when neither does.

### SPF — which servers may send as this domain

One `TXT` record on the domain that appears in the envelope sender (the Return-Path). With
Resend that is the `send.<domain>` subdomain the dashboard creates; with SendGrid it is the
`em####.<domain>` subdomain.

```
send.example.com.      TXT  "v=spf1 include:amazonses.com ~all"      (Resend generates the exact value)
em1234.example.com.    TXT  "v=spf1 include:sendgrid.net ~all"      (SendGrid, automated security off)
```

- **Exactly one SPF record per name.** Two `v=spf1` records at the same name is a permanent
  error (`permerror`), not a merge.
- The `include:` chain may cost at most 10 DNS lookups; each provider's include counts
  against that. Keep the list short.
- `~all` (soft fail) while testing, `-all` once the record is proven. A hard fail on a
  record that forgot a legitimate sender bounces real mail.
- If the `From` address is `no-reply@updates.example.com` but the Return-Path is
  `send.example.com`, SPF does not _align_ (a subdomain of a sibling is not a subdomain of
  the `From` domain under relaxed alignment). DKIM carries authentication in that case, and
  DMARC still passes on DKIM alone. Sending from the same name as the return path's parent
  keeps both aligned.

### DKIM — the signature that proves the message was not altered

The provider holds the private key and signs every message; the public key sits in DNS:

```
resend._domainkey.example.com.   TXT  "p=MIGfMA0GCSqGSIb3DQEBAQUAA4GN…"      (Resend)
s1._domainkey.example.com.       CNAME  s1.domainkey.u1234.wl123.sendgrid.net.  (SendGrid)
s2._domainkey.example.com.       CNAME  s2.domainkey.u1234.wl123.sendgrid.net.
```

- The selector in the record name (`resend`, `s1`, `s2`) is the one the signer puts in the
  `DKIM-Signature` header. The dashboard's value is authoritative; do not retype it.
- A 2048-bit key is what both providers generate. Do not shorten it.
- Rotating a key means publishing the new record before the provider switches to it.

### DMARC — what the receiver does when both fail

One `TXT` record at `_dmarc.<domain>`, and it is what ties SPF and DKIM to the `From`
domain:

```
_dmarc.example.com.  TXT  "v=DMARC1; p=none; rua=mailto:dmarc@example.com; adkim=r; aspf=r; pct=100"
```

Roll it out in three steps rather than starting at `reject`:

1. **`p=none` with `rua=`** for at least two weeks. Nothing is blocked; the daily reports
   show which senders are failing and whether they are yours. Point `rua` at a mailbox
   someone reads — an aggregate report nobody reads is the same as no DMARC monitoring.
2. **`p=quarantine` with `pct=25`, raising to 100** once the reports are clean. This is the
   step that catches a forgotten sender (a form, a newsletter, a cron job) before it starts
   bouncing.
3. **`p=reject`.** Only now. Add `ruf=` only if someone will read forensic reports; they
   contain message content and most large receivers no longer send them.

`adkim=r`/`aspf=r` (relaxed, the default) let a subdomain of the `From` domain align. Use
`s` (strict) only when every sender uses exactly the `From` domain. If the domain has
subdomains that never send mail, `sp=reject` protects them separately.

### Checking it, once the records are live

```bash
dig +short TXT  resend._domainkey.example.com     # the DKIM public key
dig +short TXT  send.example.com                  # the SPF record (Resend)
dig +short TXT  _dmarc.example.com                # the DMARC policy
dig +short MX   send.example.com                  # the bounce return path (Resend)
```

Then send one real message to a mailbox you control and read its headers: `Authentication-Results`
should say `spf=pass`, `dkim=pass` and `dmarc=pass`. A `dkim=pass` with `spf=fail` is normal
while the Return-Path is still being set up; `dmarc=fail` is not.

## Variables the API reads

All optional. With none of them set the API boots, renders every template, and sends
nothing.

| Variable                  | Default                          | Meaning                                                                               |
| ------------------------- | -------------------------------- | ------------------------------------------------------------------------------------- |
| `EMAIL_PROVIDER`          | unset                            | `resend`, `sendgrid`, `smtp`, or unset. Unset = no transport; every send is `skipped` |
| `EMAIL_FROM`              | —                                | Sender, `VISION <no-reply@mail.example>`. **Required** when a provider is set         |
| `EMAIL_REPLY_TO`          | unset                            | Reply-To for every message unless one sets its own                                    |
| `RESEND_API_KEY`          | —                                | SMTP password for Resend; required when `EMAIL_PROVIDER=resend`                       |
| `SENDGRID_API_KEY`        | —                                | SMTP password for SendGrid; required when `EMAIL_PROVIDER=sendgrid`                   |
| `EMAIL_SMTP_HOST`         | —                                | Required when `EMAIL_PROVIDER=smtp`                                                   |
| `EMAIL_SMTP_PORT`         | `587`                            | 1–65535                                                                               |
| `EMAIL_SMTP_SECURE`       | `true` on port 465, else `false` | Implicit TLS from the first byte vs STARTTLS                                          |
| `EMAIL_SMTP_USER`         | unset                            | Optional: some relays accept an authenticated IP with no username                     |
| `EMAIL_SMTP_PASSWORD`     | —                                | Required when `EMAIL_PROVIDER=smtp`                                                   |
| `EMAIL_APP_BASE_URL`      | first `WEB_ORIGIN`               | Absolute origin the links point at, no trailing slash                                 |
| `EMAIL_LINK_SECRET`       | derived from `JWT_ACCESS_SECRET` | HMAC key for the one-time links; at least 32 characters when set                      |
| `EMAIL_VERIFY_TTL_HOURS`  | `24`                             | Lifetime of a confirmation link (1–168)                                               |
| `EMAIL_RESET_TTL_MINUTES` | `30`                             | Lifetime of a reset link (5–240)                                                      |

A half-configured mailer fails at boot on purpose: a provider with no key, or a key with no
`EMAIL_FROM`, is a process that would silently drop every message. The errors name the
variable.

Deriving `EMAIL_LINK_SECRET` from `JWT_ACCESS_SECRET` means rotating the JWT secret also
retires every outstanding link. Set it explicitly if links must survive that rotation.

## The two flows, and what makes a link single-use

`EmailService` owns both flows; `docs/web-auth.md` covers the sign-in side.

- **Confirmation.** `requestEmailVerification(userId)` reads the address from the row (never
  from the caller), signs a link for it, and sends. `confirmEmail(token)` checks the
  signature, refuses a link whose address no longer matches the account, then sets
  `users.email_verified_at` **only where it is still null**. Two requests racing the same
  link produce exactly one update.
- **Reset.** `requestPasswordReset(email)` answers `accepted` whether or not the address has
  an account and whether or not a message went out, so the route cannot be used to ask "does
  this person have an account here". The link carries a fingerprint of the stored password
  hash. `resetPassword(token, newPassword)` refuses a link whose fingerprint no longer
  matches, and then changes the password **and** revokes every open session in one
  statement, so there is no window where the new password exists while an old session still
  works. Changing the hash is also what retires the link: a second use finds a fingerprint
  that no longer matches.

The tokens are HMAC-SHA256 over `{purpose, userId, email, fingerprint?, issuedAt, expiresAt}`
with the purpose inside the signed payload, so a confirmation link cannot be presented as a
reset link. Nothing about a token is logged, and neither is the recipient address.

## Not built yet (and what it needs)

1. **The two pages the links land on.** `/ar|en/verify-email?token=…` and
   `/ar|en/reset-password?token=…` do not exist in `apps/web`, and neither do the API routes
   that would call `confirmEmail` / `resetPassword`. Until they do, a link is signed and
   delivered but reaches a 404. That is the web half of the flow, and it is a separate work
   package: a page that reads the token, posts it, and shows one message for every outcome.
2. **The routes that start the flows.** `POST /auth/verify-email/request`,
   `POST /auth/password-reset/request` and their confirmations need the rate limits the auth
   routes already use (`AUTH_RATE_LIMIT_PER_MINUTE`) and a response that never varies with
   whether the account exists.
3. **An outbox or a retry.** A provider that is down returns an error from `send()`; the
   caller sees it and nothing is retried. At this volume a retry queue is not worth its
   moving parts, but a failed send is currently only visible in the log line
   `event=email_skipped` / the thrown provider error.

## Local development without sending anything

- Tests inject a transport and a password hasher; `apps/api/src/email/*.spec.ts` asserts on
  the rendered message and on the database calls, and no test opens a socket.
- To look at a message by hand, render it and open the HTML in a browser:
  `renderTemplate({ purpose: 'welcome', data: { locale: 'ar', catalogUrl: 'http://localhost:3000/ar/cars' } })`.
- To exercise real SMTP against a throwaway server, run Mailpit (`docker run -p 1025:1025
-p 8025:8025 axllent/mailpit`) and set `EMAIL_PROVIDER=smtp`,
  `EMAIL_SMTP_HOST=localhost`, `EMAIL_SMTP_PORT=1025`, `EMAIL_SMTP_USER` unset,
  `EMAIL_SMTP_PASSWORD=anything`, `EMAIL_SMTP_SECURE=false`, plus an `EMAIL_FROM`. Mailpit
  accepts any password and shows the message at `http://localhost:8025`.

## Sources

Checked on 2026-12-15 against the providers' own documentation:

- Resend SMTP settings (host, ports, username): <https://resend.com/docs/send-with-smtp>
- Resend domains, subdomains and record shapes: <https://resend.com/docs/add-a-domain>
- Resend free plan limits (100 emails/day, 3 domains): <https://resend.com/pricing>
- SendGrid domain authentication and the record sets: <https://www.twilio.com/docs/sendgrid/ui/account-and-settings/how-to-set-up-domain-authentication>
- SendGrid free trial (100 emails/day for 60 days, no permanent free plan): <https://www.twilio.com/en-us/products/email-api/pricing> and <https://support.sendgrid.com/hc/en-us/articles/35270136965403>
