# Setup: UptimeRobot (free) and the GitHub uptime workflow

Nothing here has been done. Needs an owner-held account. Limits must be re-checked on
uptimerobot.com/pricing on the day of setup: when read on 2026-12-08 the page showed a free
tier with a small number of monitors and a coarser check interval than the paid plans (the
page text listed both 10 and 50 monitors for different tiers, so the free number is not
settled here).

## Steps

1. Owner creates the account with an email that someone reads every day.
2. Add monitor: type **HTTP(s) - Keyword**, URL `https://<api-host>/health`, keyword
   `"status":"ok"` (this also fails when the database is down, because `/health` answers 503
   `DATABASE_DOWN`). Use the shortest interval the free plan allows.
3. Add a second monitor on the website home page (HTTP(s)).
4. Alert contacts: the owner's email, and a second person if there is one. Optional: a
   Telegram or webhook contact if the plan includes it.
5. In GitHub: Settings > Secrets and variables > Actions > Variables, add `UPTIME_URL` =
   `https://<api-host>`. `.github/workflows/uptime.yml` then checks every 15 minutes and a failed
   run emails watchers. This is a second, independent alert.

## Test that it works

1. Stop the API for longer than the monitor interval plus a minute.
2. Confirm the alert email arrives and note its time. Start the API: the recovery email arrives.
3. Run the workflow by hand (Actions > uptime > Run workflow) with the API stopped: it fails.
   Keep the two emails as evidence.
