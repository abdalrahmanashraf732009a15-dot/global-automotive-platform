# Monitoring and alerting (WP25)

What the API tells an operator about itself, and what watches it. Everything
here is free and self-hosted: no account, no paid service, and nothing leaves
the machine unless `SENTRY_DSN` is set to an endpoint you own.

Code: `apps/api/src/monitoring/`. Local stack: `docker-compose.monitoring.yml`
and `ops/monitoring/`.

## Routes

| Route              | Answers                                                                  | Status codes |
| ------------------ | ------------------------------------------------------------------------ | ------------ |
| `GET /health`      | Deep check: database, migrations, rate-limit store, media storage, timed | 200, 503     |
| `GET /health/live` | Liveness only. Touches no dependency, so a probe cannot fail on one      | 200          |
| `GET /metrics`     | Prometheus text exposition of everything below                           | 200          |

`/health` keeps the shape it had before this work (`status`, `database`,
`build`, `uptimeSeconds`) and adds `timestamp` and `checks[]`, one entry per
dependency with `status`, `durationMs` and a scrubbed `detail`. `status` is
`ok` or `degraded`; `degraded` means a non-critical check failed.

Only the database is critical: it is the one dependency nothing can be answered
without, so a failed database check returns 503 `DATABASE_DOWN` in the standard
error shape, exactly as before. A failed migrations, Redis or media check is
reported as `degraded` with HTTP 200 and is visible in
`health_check_status{check=...}`, which is what the alert watches.

A check that the deployment does not configure (no `REDIS_URL`) reports
`skipped` and exports **no** status series, so an alert on it cannot fire.

The migrations check is a comparison, not a count: the rows in `pgmigrations`
must equal the number of migration files this build ships
(`packages/db/migrations`), and a difference fails the check with
`migrations: N applied, M expected`. A database three migrations behind answers
`SELECT 1` happily, so the count on its own proved nothing. A deployment that
ships only the built API sets `MIGRATIONS_EXPECTED`; when neither the files nor
the variable is available the check is `skipped`, not a false `up`.

| Variable              | Default                  | Meaning                                                      |
| --------------------- | ------------------------ | ------------------------------------------------------------ |
| `SENTRY_DSN`          | unset                    | Sentry-protocol endpoint for error reports; unset = log only |
| `MIGRATIONS_EXPECTED` | unset                    | How many migrations this build expects applied               |
| `MIGRATIONS_DIR`      | `packages/db/migrations` | Where to count them when `MIGRATIONS_EXPECTED` is unset      |

`/metrics` is exempt from the rate limiter (`@SkipThrottle`): a scrape answered
with 429 would make Prometheus mark a healthy API as down. It is deliberately
absent from `docs/api/openapi.json` (`@ApiExcludeController`): the body is the
Prometheus text format, not JSON, and a JSON contract would describe it wrongly.

## What is exported

| Metric                               | Type      | Labels                      | Source                              |
| ------------------------------------ | --------- | --------------------------- | ----------------------------------- |
| `http_requests_total`                | counter   | `method`, `route`, `status` | every request, on finish            |
| `http_request_duration_seconds`      | histogram | `method`, `route`           | every request                       |
| `http_requests_in_flight`            | gauge     | `method`                    | every request                       |
| `health_check_status`                | gauge     | `check`                     | last deep health run (1 up, 0 down) |
| `health_checks_total`                | counter   | `check`, `status`           | every deep health run               |
| `error_events_total`                 | counter   | `source`                    | errors handed to the tracker        |
| `error_reports_total`                | counter   | `result`                    | delivery to a Sentry endpoint       |
| `db_pool_connections`                | gauge     | `state`                     | connection pool, at scrape time     |
| `db_pool_max_connections`            | gauge     | -                           | configured pool size                |
| `process_uptime_seconds`             | gauge     | -                           | process                             |
| `process_resident_memory_bytes`      | gauge     | -                           | process                             |
| `nodejs_heap_used_bytes`             | gauge     | -                           | process                             |
| `app_info`                           | gauge     | `build`, `node`, `env`      | build identity                      |
| `metrics_label_series_dropped_total` | counter   | `family`                    | cardinality cap, when it trips      |

`route` is the matched route pattern (`/vehicles/:id`), never the URL, so the
label space is bounded by the code rather than by what a client sends. A request
that matched no route is `unmatched`. A family stops creating series after 500
and reports what it refused in `metrics_label_series_dropped_total`.

## Structured logging

Every line is one JSON object. Inside a request each line carries:

- `requestId` - the ULID (or accepted incoming `x-request-id`) that is also in
  the `x-request-id` response header and in the error body;
- `traceId` and `spanId` - W3C Trace Context. An incoming `traceparent` is
  honoured (the API joins the caller's trace) and the response carries a
  `traceparent` for the same trace with the API's own span id.

No personal data is logged, by construction and as a second layer:

- the HTTP log serializer writes the method, the URL **without its query
  string**, and the status: never a body, never a query, never a cookie or
  token value;
- `pino` redaction drops `authorization`, `cookie`, `set-cookie`, `x-api-key`,
  `x-forwarded-for`, request bodies and any `*.password`, `*.token`,
  `*.email`, `*.phone` field;
- text the API does not control (a thrown error's message, a database error, a
  stack line) goes through `scrubText`: e-mail addresses, bearer tokens, JWTs,
  connection strings with credentials, secret query parameters, IPv4 addresses,
  card-like numbers and international phone numbers are replaced with a
  bracketed marker. Ids, counts and timestamps are kept, because they are what
  makes a report useful.

## Error tracking

`apps/api/src/monitoring/error-tracker.ts` speaks the Sentry protocol: a 5xx or
an unhandled exception becomes a Sentry event (with `request_id`, `trace_id`,
`route`, `method`, `status_code` tags and the trace context) and is POSTed as an
envelope to the DSN's endpoint.

| `SENTRY_DSN` | What happens                                                                                                                         |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| unset        | Nothing is sent. The same event is written to the structured log, so it can be collected later.                                      |
| set          | The envelope is sent to that endpoint (self-hosted Sentry, GlitchTip, or any implementation of the protocol: all free to self-host). |

Delivery never blocks or fails a response: `capture()` cannot throw, the POST
has a 3 s timeout, and a failure is counted in
`error_reports_total{result="failed"}` and logged as a warning. 4xx responses
are not reported - a rejected request is the API working.

## Running the local stack

```bash
# 1. the API, with a database (see docs/ops/local-setup.md)
pnpm --filter @gap/api dev

# 2. Prometheus + Alertmanager
docker compose -f docker-compose.monitoring.yml up -d

# Prometheus:   http://localhost:9090   (Status > Targets, Alerts)
# Alertmanager: http://localhost:9093
```

Prometheus scrapes `host.docker.internal:4000/metrics` every 15 s
(`ops/monitoring/prometheus.yml`). The rules are in
`ops/monitoring/alerts.yml`. Alertmanager ships with an `unconfigured` receiver:
alerts are visible in both UIs but nothing is delivered until you point
`ops/monitoring/alertmanager.yml` at a webhook you own (see the comments there).

`alerts-contract.spec.ts` fails if a rule names a metric the scrape does not
export, so a renamed metric cannot silently disable an alert.

## Alerts

| Alert                     | Fires when                                        | For | Severity |
| ------------------------- | ------------------------------------------------- | --- | -------- |
| `ApiDown`                 | `up{job="gap-api"} == 0`                          | 2m  | critical |
| `DatabaseDown`            | `health_check_status{check="database"} == 0`      | 1m  | critical |
| `MigrationsNotApplied`    | `health_check_status{check="migrations"} == 0`    | 10m | warning  |
| `RedisDown`               | `health_check_status{check="redis"} == 0`         | 5m  | warning  |
| `MediaStorageNotWritable` | `health_check_status{check="media_storage"} == 0` | 10m | warning  |
| `NoTraffic`               | no request in 10 minutes                          | 15m | info     |
| `HighErrorRate`           | more than 2% of requests are 5xx                  | 5m  | critical |
| `HighLatencyP95`          | p95 request latency above 500 ms                  | 10m | warning  |
| `RateLimitedStorm`        | more than 1 request/second answered 429           | 10m | warning  |
| `DatabasePoolSaturated`   | `db_pool_connections{state="waiting"} > 0`        | 5m  | warning  |

The thresholds are starting points from what the API already promises (the
health route, the rate limits), not from production traffic. Tighten them once
there is data.

## What is not here

- **No log shipping and no tracing backend.** Lines are JSON on stdout with the
  ids attached; sending them somewhere is a deployment decision.
- **No external uptime monitor.** An account on one is a separate owner
  decision; `/health/live` and `/health` are the endpoints it would poll.
- **No paid service anywhere in the path.** Prometheus, Alertmanager, and every
  Sentry-protocol server are self-hosted and free.
- **No dashboard.** Grafana is free and can read this Prometheus, but a
  dashboard nobody has looked at is not evidence; the alerts above are what
  pages a person.
