# Rate limiting (Stage 03, J2)

The API limits requests with `@nestjs/throttler`. Public behaviour (limits, headers,
429 error body, OpenAPI) is unchanged from Stage 02.1.

## Configuration

| Variable                                | Default | Meaning                                                                                                                                                                                                                                                                                                       |
| --------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `RATE_LIMIT_PER_MINUTE`                 | `60`    | Default bucket limit per minute (reads and everything without an override). Existing number.                                                                                                                                                                                                                  |
| `SECURITY_RATE_LIMIT_PER_MINUTE`        | `100`   | Edge ceiling per client IP, enforced by `apps/api/src/security/rate-limit.middleware.ts` (WP24). Per client, never global; in-memory per API instance, no store needed. Runs before the throttler, so the tighter of the two applies.                                                                         |
| `SECURITY_SERVER_RATE_LIMIT_PER_MINUTE` | `1000`  | Edge ceiling for server-to-server calls (no Origin, no Sec-Fetch-*), per source IP, in `apps/api/src/common/throttle/server-limit.middleware.ts` (WP51). The web tier reaches the API from one address for the whole site, so its calls get their own bucket instead of spending a visitor's 100.             |
| `AUTH_RATE_LIMIT_PER_MINUTE`            | `10`    | Limit for `/auth/*` (stricter than reads). Existing number, now sourced from config instead of a literal in the decorator (`src/config/auth-throttle.ts`).                                                                                                                                                    |
| `REDIS_URL`                             | unset   | When set, counters live in Redis and are shared by every API instance. Unset: in-memory store (local dev and most tests).                                                                                                                                                                                     |
| `RATE_LIMIT_ON_STORE_ERROR`             | unset   | `open` or `closed`: what to do when the store (Redis) errors. Unset = route-aware default: `open` for public routes, `closed` for `/auth/*`.                                                                                                                                                                  |
| `CONTACT_RATE_LIMIT_PER_MINUTE`         | `5`     | Limit for `POST /contact`, the one public route that writes a row on every request (`src/config/contact-throttle.ts`).                                                                                                                                                                                        |
| `TRUST_PROXY_HOPS`                      | `0`     | Trusted reverse proxies in front of the API; validated at startup as an integer 0-5. Wired to Express `trust proxy` so rate limits key on the real client IP. At startup with `NODE_ENV=production` and `TRUST_PROXY_HOPS=0` the API logs a loud warning: all proxied traffic would share the proxy's bucket. |

## Edge ceiling: two buckets, one middleware each (WP24, split in WP51)

The throttler is per route. In front of it sits a coarser per-IP ceiling that counts in a
fixed one-minute window, keeps its counters in memory and answers with `RateLimit-Limit`,
`RateLimit-Remaining`, `RateLimit-Reset`, `RateLimit-Policy`, `RateLimit-Bucket` and, on a
refusal, `Retry-After`.

One address can be a whole website or a single visitor, so there are two buckets and one
middleware owns each. Each request is counted exactly once: a middleware passes the other
bucket's requests straight through without touching their counter or their headers.

| Bucket   | Middleware                                                | Ceiling                                                                 | Who lands in it                                                                                    | Code on refusal       |
| -------- | --------------------------------------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | --------------------- |
| `client` | `apps/api/src/security/rate-limit.middleware.ts`          | `SECURITY_RATE_LIMIT_PER_MINUTE`, default **100** per client IP         | A request carrying `Origin` or any `Sec-Fetch-*` header: a browser, and anything that imitates one | `RATE_LIMIT_EXCEEDED` |
| `server` | `apps/api/src/common/throttle/server-limit.middleware.ts` | `SECURITY_SERVER_RATE_LIMIT_PER_MINUTE`, default **1000** per source IP | A request with neither: the web tier's own server-side fetch, a script, a CLI                      | `SERVER_LIMIT`        |

The distinction is made from the request the API received, not from a forwarded header.
Nothing here reads or trusts `X-Forwarded-For` for this decision, and the web tier's
traffic is not relabelled as a visitor's: its calls get their own, higher ceiling so that
the whole site cannot spend one visitor's budget. `RateLimit-Bucket` says which bucket
answered, so a refusal is never ambiguous in a log or in a support ticket.

The two codes are the one place the layers are told apart on purpose. A visitor over the
ceiling is a client that should back off (`RATE_LIMIT_EXCEEDED`, same code as the
throttler). The web tier over its ceiling is not a visitor at all: it means the deployment
is asking the API for more than it allows, and that has to be visible as such in a log, an
alert or a support ticket instead of reading like a busy visitor. So the server bucket
answers `429 SERVER_LIMIT`, and nothing else does.

Both buckets are deliberately store-free: no Redis, no I/O, so a store outage cannot take
the API down with it. The cost is that each counter is per process - see
`docs/security/owasp-checklist.md` ("Known gaps"). The shared, cross-instance count stays
with the throttler above.

The classification itself (`isServerToServer`) and the counter (`FixedWindowCounter`) live
once, in `apps/api/src/common/throttle/fixed-window.ts`, so the two buckets cannot drift
apart in how they decide who a caller is.

## The numbers, side by side

| Limit                       | Number          | Scope                     | Code on refusal       |
| --------------------------- | --------------- | ------------------------- | --------------------- |
| Throttler, default bucket   | **60**/minute   | per route, per user or IP | `RATE_LIMIT_EXCEEDED` |
| Throttler, `/auth/*`        | **10**/minute   | per route, per user or IP | `RATE_LIMIT_EXCEEDED` |
| Throttler, `POST /contact`  | **5**/minute    | per route, per user or IP | `RATE_LIMIT_EXCEEDED` |
| Edge limiter, client bucket | **100**/minute  | per client IP             | `RATE_LIMIT_EXCEEDED` |
| Edge limiter, server bucket | **1000**/minute | per source IP             | `SERVER_LIMIT`        |

Every refusal carries the same body shape
(`{ statusCode, code, message, requestId, timestamp }`), whichever layer produced it, so a
client that only wants to back off parses one thing. The one code that differs is the
server bucket's, for the reason above.

## Where the client address comes from

Every route keys on `user:<id>` when a bearer token verifies, otherwise on
`ip:<client ip>`. For the public contact form there is no token, so the address is the
whole limit.

`POST /contact` is called by the web app's own route handler (`apps/web/src/app/api/contact/route.ts`),
which runs on the server. It forwards the visitor's address as a single `x-forwarded-for`
value (`apps/web/src/lib/client-ip.ts`: `x-real-ip` when the platform sets it, else the
leftmost entry of the incoming chain, and only when it parses as an address). Two
settings have to agree for the limit to be per visitor rather than per web server:

1. the proxy sends the header — it does, since WP15 (order 028);
2. the API trusts exactly one hop, i.e. `TRUST_PROXY_HOPS=1`. With the default `0`,
   Express ignores the header, `req.ip` is the web server's address, and every visitor
   shares one bucket. The startup warning described below is what makes that visible.

## Storage

- `MemoryStore`: `@nestjs/throttler` default storage, used when `REDIS_URL` is unset.
- `RedisStore` (`src/common/throttle/redis-store.ts`): one Lua script does
  `INCR` + `PEXPIRE` atomically, so two API instances count together. Keys:
  `rl:<throttler>:<tracker>` where the tracker is `user:<id>` for a valid bearer
  token, else `ip:<client ip>`.
- The client connects during app init (`OnModuleInit`) and is built with
  `enableOfflineQueue: false`: while Redis is down, every command rejects fast
  instead of queueing requests until they time out.

## Failure modes

When a store command fails (e.g. Redis down):

- The guard logs a loud structured error line: `event=rate_limit_store_error` with
  `policy`, `path`, the error message and running counters, and increments an
  in-memory counter (`open` / `closed` / `total`).
- `open`: the request is allowed. Availability first for public reads.
- `closed`: the request is rejected with `503` and the standard error body
  `{ statusCode: 503, code: "RATE_LIMIT_STORE_UNAVAILABLE", ... }`.
- Default policy (no env override): `/auth/*` fails closed so brute-force
  protection never fails silently; everything else fails open.
  Rationale: losing rate limiting on credential endpoints is a security
  regression, losing it on reads is a capacity risk that the loud log + counter
  make visible.

## Tests

- `src/common/throttle/server-limit.middleware.spec.ts`: the server bucket on its own - a
  browser request is passed through untouched, a server-to-server request gets
  `RateLimit-Bucket: server` and 1000/minute, the 1001st request in a window is refused with
  `429 SERVER_LIMIT` and `Retry-After`, each source address is counted separately, and the
  ceiling comes from config.
- `test/server-limit.spec.ts`: the same two buckets through the real app pipeline at the
  documented defaults (client 100, server 1000), including that exhausting one bucket leaves
  the other alone.
- `test/rate-limit-redis.spec.ts`: config validation (hops 0-5, error mode,
  auth limit), proxy wiring (hops=1 honours `X-Forwarded-For`; hops=0 ignores a
  spoofed header), store-down behaviour in both modes and both route classes,
  and the two-instance shared-limit test.
- The two-instance test runs when `TEST_REDIS_URL` is set (CI provides a
  `redis:7` service container). Locally:

  ```
  redis-server --port 6379 &
  TEST_REDIS_URL=redis://127.0.0.1:6379 pnpm --filter @gap/api test
  ```

  Note: the local sandbox run used a Redis 6.0.16 binary (extracted from the
  Ubuntu archive; no Docker available). The Lua script only uses
  `INCR`/`PEXPIRE`/`PTTL`, which behave the same on Redis 6 and 7. CI runs
  `redis:7`, matching docker-compose.yml.

- `docker-compose.yml` itself was not run in the sandbox (no Docker):
  UNVERIFIED there; its `redis:7-alpine` service is unchanged.
