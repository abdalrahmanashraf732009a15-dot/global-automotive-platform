# Sketchfab download-endpoint throttling — what was observed (17 Dec 2026)

All times EET (UTC+2). Evidence: logs/cycle.log decision lines, state.throttle.history, manual probes.

| window | what happened |
|---|---|
| 02:30-03:10 | steady downloads, ~1 per 20-40 s, sequential, no 429 |
| 03:10 | first 429 on `/v3/models/<uid>/download`; `/v3/search` still 200 |
| 03:10-05:00 | every probe refused, every model, with the ladder backing off 15/30/60/120 min |
| 05:00-06:05 | endpoint open again: ~130 decisions (61 accepted, 69 rejected), ~1 per 25-40 s |
| 06:05-now | refused again on the first call after the last success |

Facts that narrow it down:
- It is the endpoint, not the account or the IP as a whole: search returns 200 in the same second the download call returns 429.
- It is not per model: three different uids refused together.
- No `Retry-After` or `X-RateLimit-*` headers, so the window is not published.
- The pattern is a burst of roughly one hour of downloads followed by hours of refusal, not a per-second rate:
  pacing at one call per 2 s still trips it once the burst is spent.

Reading: a per-account quota over a multi-hour window, of the order of a few hundred download-URL calls, not a
short rate limit. At 25-40 s per model that is ~50-70 models per open window.
