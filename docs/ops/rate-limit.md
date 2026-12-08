# Rate limiting (Stage 03, J2; catalogue reads revised in Stage 1)

The API limits requests with `@nestjs/throttler`. Limits, headers and the 429 body are
documented below and in `docs/api/openapi.json`.

## Catalogue reads: 600 a minute, and a 429 that says so (Stage 1, 2026-12-08)

A catalogue page open costs the API two requests on `GET /vehicles` (the facet counts, then the
list itself), and the web app calls the API from its own server, so every reader shares that
server's bucket rather than carrying their own. At the 60/minute default a reader reached the
limit after about thirty page opens, and the page answered **500** with "the catalogue could not
be loaded", which is the wrong fact: the catalogue was fine and busy.

What changed:

- `GET /vehicles`, `/vehicles/markets`, `/vehicles/brands`, `/vehicles/:id` carry their own
  limit (`@ReadRoute()`, `src/common/read-route.decorator.ts`, resolved from
  `RATE_LIMIT_READS_PER_MINUTE` by the guard, so the running configuration decides it),
  default **600/minute** = ten requests a second, about 300 catalogue page opens a minute from
  one web server. Every other route keeps the default, `/auth/*` keeps its own 10.
- A rate-limited request answers 429 with the standard error body
  (`code: "RATE_LIMITED"` and a sentence naming the limit and the wait) and a `Retry-After` in
  **seconds**.
  Before this, the body carried the framework's own `ThrottlerException: Too Many Requests`
  text and `Retry-After` carried the remaining block in **milliseconds**, which every HTTP
  client reads as seconds.
- The web app renders a rate-limited page as a state of the route: "The catalogue is busy right
  now", the sentence that nothing is wrong with the filters, and a link that asks again with
  the same query (`CatalogueBusy`). It no longer throws into the route's error boundary, which
  is reserved for a real failure.

## Configuration

| Variable                      | Default | Meaning                                                                                                                                                                                                                                                                                                       |
| ----------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `RATE_LIMIT_PER_MINUTE`       | `60`    | Default bucket limit per minute for every route without a limit of its own (writes, admin, health). Existing number.                                                                                                                                                                                          |
| `RATE_LIMIT_READS_PER_MINUTE` | `600`   | Catalogue reads only: `GET /vehicles`, `/vehicles/markets`, `/vehicles/brands`, `/vehicles/:id` (`src/common/read-route.decorator.ts`). About 300 page opens a minute, because one open costs two requests on the list route.                                                                                 |
| `AUTH_RATE_LIMIT_PER_MINUTE`  | `10`    | Limit for `/auth/*` (stricter than reads). Existing number, now sourced from config instead of a literal in the decorator (`src/config/auth-throttle.ts`).                                                                                                                                                    |
| `REDIS_URL`                   | unset   | When set, counters live in Redis and are shared by every API instance. Unset: in-memory store (local dev and most tests).                                                                                                                                                                                     |
| `RATE_LIMIT_ON_STORE_ERROR`   | unset   | `open` or `closed`: what to do when the store (Redis) errors. Unset = route-aware default: `open` for public routes, `closed` for `/auth/*`.                                                                                                                                                                  |
| `TRUST_PROXY_HOPS`            | `0`     | Trusted reverse proxies in front of the API; validated at startup as an integer 0-5. Wired to Express `trust proxy` so rate limits key on the real client IP. At startup with `NODE_ENV=production` and `TRUST_PROXY_HOPS=0` the API logs a loud warning: all proxied traffic would share the proxy's bucket. |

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

- `test/rate-limit-reads.spec.ts`: the read routes carry the read limit rather than the write
  default (five reads pass while the third write 429s), and a 429 carries `code: RATE_LIMITED`,
  a message that names the limit, and a `Retry-After` in seconds.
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
