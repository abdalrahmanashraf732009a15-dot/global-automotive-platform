# Setup: free error tracking (Sentry, or self-hosted GlitchTip)

Nothing here has been done and the code does not send errors yet. Needs an owner-held account.

**Developer (free) plan, read from sentry.io/pricing on 2026-12-09:** **one user**, **5,000
errors a month**, 50 session replays, 5 GB of logs, 5M spans, **one** uptime monitor, a
**30-day** lookback, unlimited projects, email alerts, and PII management. Not on the free
plan: a second member, alert channels beyond email (Slack and other integrations are paid), and
the API. The paid Team plan is $26-29/month for unlimited users and 50,000 errors.

Consequences for this project: two projects (API and web) fit, because projects are unlimited;
every alert goes to one person's email; and history older than 30 days is gone. Re-read the
pricing page on the day of setup.

## Steps

1. Owner creates a Sentry account and an organization, two projects: `gap-api` (Node) and
   `gap-web` (Next.js). Each gives a DSN. A DSN is not a master secret but keep it in the
   environment, not in git.
2. Settings per project: turn on email alerts for **new issues** and enable data scrubbing
   ("Prevent storing of IP addresses" and the default sensitive-field scrubbing). A second
   person cannot hold a seat on the free plan; give them an email alias on the owner's account
   or upgrade to Team.
3. Hand the two DSNs to the developer through the vault link (never chat). Then one small change
   adds `@sentry/node` to the API (an exception filter hook, `SENTRY_DSN` env) and
   `@sentry/nextjs` to the web app. It must send nothing when the variable is empty, and must
   never attach request bodies, cookies or Authorization headers.
4. If 5,000 errors a month or one member does not fit, GlitchTip is open source and
   Sentry-compatible and works with the same SDKs, but self-hosting needs a server, and a server
   is not free. On a $0 budget the hosted free plan is the realistic option.

## Test that it works

1. In a staging or production-like run, trigger a deliberate error (a temporary route that
   throws, removed afterwards).
2. The issue appears in the project within a minute and the alert email arrives.
3. Open the event and confirm there is no password, token or cookie in it.
