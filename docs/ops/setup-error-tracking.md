# Setup: free error tracking (Sentry, or self-hosted GlitchTip)

Nothing here has been done and the code does not send errors yet. Needs an owner-held account.
Quota and plan limits change: read sentry.io/pricing on the day of setup and write the
numbers into this file. Pricing text from 2026-12-08 did not show a quota I could verify.

## Steps

1. Owner creates a Sentry account and an organization, two projects: `gap-api` (Node) and
   `gap-web` (Next.js). Each gives a DSN. A DSN is not a master secret but keep it in the
   environment, not in git.
2. Settings per project: turn on email alerts for **new issues**, limit to the owner and a
   second person, and enable data scrubbing ("Prevent storing of IP addresses" and the default
   sensitive-field scrubbing).
3. Hand the two DSNs to the developer through the vault link (never chat). Then one small change
   adds `@sentry/node` to the API (an exception filter hook, `SENTRY_DSN` env) and
   `@sentry/nextjs` to the web app. It must send nothing when the variable is empty, and must
   never attach request bodies, cookies or Authorization headers.
4. If the free quota does not fit, GlitchTip (open source, Sentry-compatible, self-hosted)
   works with the same SDKs but needs a server to run: that is not free of effort.

## Test that it works

1. In a staging or production-like run, trigger a deliberate error (a temporary route that
   throws, removed afterwards).
2. The issue appears in the project within a minute and the alert email arrives.
3. Open the event and confirm there is no password, token or cookie in it.
