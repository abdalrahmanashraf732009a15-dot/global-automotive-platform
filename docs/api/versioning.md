# API versions and the deprecation policy (WP63, order 066)

The client surface of the API is versioned in the URL. Every route a client may call lives
under `/api/v1`, and the version in the path is the compatibility promise: a client pinned
to `v1` keeps working until `v1` is retired under the policy below, and no change shipped
inside `v1` breaks it.

```
GET  http://localhost:4000/api/v1/vehicles
POST http://localhost:4000/api/v1/auth/login
GET  http://localhost:4000/api/docs          # Swagger UI, unversioned
GET  http://localhost:4000/health            # operational, unversioned
```

## What moved, and what did not

| Surface                         | Path                                 | Behavior                      |
| ------------------------------- | ------------------------------------ | ----------------------------- |
| Supported client API (`v1`)     | `/api/v1/...`                        | Active; contract `1.0.0`      |
| Historical root path            | `/vehicles`, `/auth/login`, etc.     | `308` to `/api/v1/...`        |
| Unversioned API alias           | `/api`, `/api/<route>`               | `308` to `/api/v1...`         |
| Unsupported explicit version    | `/api/v2/...`, `/api/v1.1/...`, etc. | `400 UNSUPPORTED_API_VERSION` |
| Swagger UI and contract         | `/api/docs`, `/api/docs-json`        | Unversioned                   |
| Health (liveness and readiness) | `/health`, `/health/live`            | Unversioned                   |
| Prometheus metrics              | `/metrics`                           | Unversioned                   |

The client route families under `/api/v1` are `accounts`, `admin`, `auth`, `builds`,
`contact`, `currencies`, `media`, `push`, `search`, `studio`, `users`, `vdv`, and
`vehicles`. The [OpenAPI contract](../../apps/api/openapi.json) lists each operation,
method, and canonical path. The operational and documentation paths stay where they are
so existing probes, scrapers, and readers can continue to use them.

### Legacy aliases

Historical root paths (e.g. `/vehicles?take=5`) and unversioned `/api/*` aliases
(e.g. `/api/vehicles?take=5`) answer **308 Permanent Redirect** to
`/api/v1/vehicles?take=5`. A client that follows 308 preserves the HTTP method and body,
including on login `POST`. An allowed browser origin can preflight the old path before it
receives the redirect. The canonical destination still applies normal CORS, rate limit,
authentication, and CSRF rules.

Both aliases are pinned to `v1` and must not silently move callers to a new major. New
clients should call `/api/v1` directly. Cookies issued before WP63 with `Path=/auth`
are not sent by browsers to `/api/v1/auth`. If an existing session still has only that
cookie when the route moves, the client needs to sign in again to get a refresh cookie
scoped to the canonical auth path.

### Unsupported versions

The first segment after `/api/` is reserved for versions when it starts with `v` and a
number (case-insensitive, after URL decoding). Only the canonical `v1` spelling is
supported. An unsupported explicit version returns **400 Bad Request** immediately,
without a redirect or fallback. For example, `GET /api/v2/vehicles` returns:

```json
{
  "statusCode": 400,
  "code": "UNSUPPORTED_API_VERSION",
  "message": "Unsupported API version. Use /api/v1 for supported routes.",
  "requestId": "01JEXAMPLE0000000000000000",
  "timestamp": "2026-12-18T18:00:00.000Z"
}
```

A missing resource in a supported version (e.g. `/api/v1/not-a-route`) still returns
`404 NOT_FOUND`. There are no deprecated or retired versions today; `410 Gone` below is
reserved for a formerly supported version after its announced sunset.

## What a version is

- **The URL major is the compatibility boundary.** `v1` is one promise; `v2` will be
  another, served alongside it.
- **`info.version` in the OpenAPI document is the contract's own semver**, and its major
  must equal the number in the URL (`API_VERSION` in `apps/api/src/openapi/spec.ts`,
  `API_URL_VERSION` in `apps/api/src/config/api-version.ts`; a test fails if they drift).
- **Minor and patch changes ship inside the current version** and are additive only.

The contract itself is generated from the controllers and DTOs, never written by hand:
`apps/api/openapi.json` is produced by `pnpm --filter @gap/api openapi`, and two gates keep
it honest — `apps/api/test/contract.spec.ts` (the committed file equals the running code,
and every documented route answers as documented) and `apps/api/test/openapi.spec.ts` (the
document covers exactly the routes the app serves).

## What counts as a breaking change

A change is breaking, and needs a new URL version, when it:

- removes a path, an operation, or a documented response status;
- adds a required request body or a required request field, or removes a request field
  (the API refuses unknown fields, so a field a client still sends becomes a `400`);
- narrows a request enum, changes a field's type, or removes a field from a response;
- removes a parameter, makes an optional parameter required, or puts authentication on a
  route that did not need it.

A change is **additive**, and needs no version, when it adds a path, an operation, an
optional field, or a response status. Adding a value to a response enum is treated as
breaking: a client that switches exhaustively on the enum did not agree to the new value.

This list is not a convention someone remembers. `pnpm --filter @gap/api openapi:breaking`
(`apps/api/scripts/check-openapi-breaking.ts`, rules in `apps/api/src/openapi/breaking.ts`)
diffs the working-tree document against a base ref and exits non-zero when a breaking
change ships without a version bump:

```bash
pnpm --filter @gap/api openapi:breaking -- --base origin/feat/vision-phase-a
```

## Deprecation policy

A version is deprecated when its successor is generally available. Deprecation is
announced, timed, and observable by a client without reading this repository.

### How long a deprecated version lives

- **Minimum support window: 12 months** from the day the successor version is generally
  available, and never fewer than **two minor releases of the successor**, whichever ends
  later.
- **At least 90 days' notice** before the `Sunset` date, so a client that only reads
  response headers still has a quarter to migrate.
- During the window the deprecated version keeps receiving **security fixes and
  correctness fixes**. It does not receive new features, new routes, or new fields.
- Removal happens on the announced `Sunset` date and not before. A version is never
  withdrawn early for convenience; if a security issue forces an earlier withdrawal, it is
  treated as an incident: clients are notified directly and the reason is published.

### How clients are told

1. **Response headers on every request to the deprecated version.**
   - `Deprecation: @<unix-seconds>` (RFC 9745): when the version became deprecated.
   - `Sunset: <HTTP-date>` (RFC 8594): when it stops answering.
   - `Link: </api/v2>; rel="successor-version"` and `Link: <...>; rel="deprecation"`.
2. **The documentation**: a banner on this page and on the Swagger page, naming the
   successor and the sunset date.
3. **`CHANGELOG.md`**: an entry when the version is deprecated and another when it is
   removed.
4. **A direct notice** to the registered API clients the owner holds (the project keeps no
   API-client registry of its own; the owner sends this), at deprecation and again 30 days
   before the sunset.

After the sunset date the removed version answers **`410 Gone`** with the successor's path
in the body and in a `Link` header, rather than a `404`: a client that missed every notice
learns why it stopped working instead of concluding the resource vanished.

### Shipping a new version

1. Bump `API_VERSION` to the new major in `apps/api/src/openapi/spec.ts` and the version in
   `apps/api/package.json` in the same commit (the contract suite fails if they differ).
2. Add the new URL version to `apps/api/src/config/api-version.ts` and mount the new
   controllers under it; keep the old version's controllers mounted unchanged.
3. Keep the legacy aliases on `v1` while it is supported. On retirement, apply the
   documented sunset response rather than silently switching a legacy caller to a new major.
4. Regenerate `apps/api/openapi.json`, run the contract, breaking and versioning suites.
5. Add the deprecation headers to the previous version, update this page and
   `CHANGELOG.md`, and send the owner the notice to forward.

## The versioning tests

`apps/api/test/api-versioning.spec.ts` checks that:

- a canonical `/api/v1` route answers and is listed in the OpenAPI contract;
- an unsupported version returns `400 UNSUPPORTED_API_VERSION` without redirecting;
- both kinds of legacy paths keep the query on `GET` and the method and body on `POST`
  after following `308`;
- operational and Swagger paths still answer without versioning, and missing routes
  inside `v1` still return `404`;
- the URL major and OpenAPI contract major agree.
