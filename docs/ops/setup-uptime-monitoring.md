# Setup: UptimeRobot (free) and the GitHub uptime workflow

Nothing here has been done. Needs an owner-held account.

**Free plan, read from uptimerobot.com/pricing on 2026-12-09:** $0/month, **50 monitors**, a
**5-minute** monitoring interval, keyword monitors included, HTTP/port/ping, slow-response
alerts, and email alerts to every team member. SMS and voice-call alerts are **not** included
(credits are sold separately). The cheapest paid plan (Solo) is $12-13/month for 10 monitors at
a 60-second interval. The earlier note in this file could not settle whether the free tier was
10 or 50 monitors: it is 50, and the 10 belongs to the paid Solo tier. Re-read the page on the
day of setup; free tiers change.

**What a 5-minute interval means:** an outage is noticed up to five minutes late, and an outage
shorter than the interval can be missed completely. That is the free plan's trade, not a defect
of the setup.

## Steps

1. Owner creates the account with an email that someone reads every day.
2. Add monitor: type **HTTP(s) - Keyword**, URL `https://<api-host>/health`, keyword
   `"status":"ok"` (this also fails when the database is down, because `/health` answers 503
   `DATABASE_DOWN`). Use the shortest interval the free plan allows.
3. Add a second monitor on the website home page (HTTP(s)).
4. Alert contacts: the owner's email. A second person cannot be a separate user on the free
   plan (extra seats are paid), so give them an email alias or a shared inbox that the owner's
   alert contact also goes to. Webhook and Telegram contacts need a paid plan.
5. In GitHub: Settings > Secrets and variables > Actions > Variables, add `UPTIME_URL` =
   `https://<api-host>`. Until that variable exists the job is skipped, so nothing runs and
   nobody is mailed. Once it is set, `.github/workflows/uptime.yml` checks every 15 minutes and
   a failed run emails watchers. This is a second, independent alert, and it is the weaker one: GitHub
   Actions is suspended for this repository until the private-repo allowance resets (the
   workflow does not start at all), and GitHub pauses scheduled workflows in a public repository
   after 60 days without a commit. Do not count it as monitoring until a run has actually
   probed the site.

## What is manual for the owner, and what is not

Manual: create the account, add the two monitors, confirm the email alert contact, set
`UPTIME_URL`, and run the test below. Nothing here is code that a developer can do for the owner
without their account.

Already in the repository: `/health` answers 200 `{"status":"ok","database":"up"}` or 503
`DATABASE_DOWN`, so one keyword monitor covers both the API and its database.

## Test that it works

1. Stop the API for longer than the monitor interval plus a minute.
2. Confirm the alert email arrives and note its time. Start the API: the recovery email arrives.
3. Run the workflow by hand (Actions > uptime > Run workflow) with the API stopped: it fails.
   Keep the two emails as evidence.
