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

| Surface                         | Path                                      | Versioned              |
| ------------------------------- | ----------------------------------------- | ---------------------- |
| Client API                      | `/api/v1/...`                             | yes                    |
| The pre-versioning API          | `/api/...` answers `308` to `/api/v1/...` | no (a permanent alias) |
| Swagger UI and the document     | `/api/docs`, `/api/docs-json`             | no                     |
| Health (liveness and readiness) | `/health`, `/health/live`                 | no                     |
| Prometheus metrics              | `/metrics`                                | no                     |

The three unversioned groups are unversioned for one reason: the deployment polls them.
`/health` is the container healthcheck and the load balancer's probe, `/metrics` is what
Prometheus scrapes (`ops/monitoring/prometheus.yml`), and `/api/docs` documents every
version at once so it cannot belong to one. Their paths are named in
`apps/api/src/config/api-version.ts` so the exclusion is a decision, not an oversight.

### The legacy alias

`/api/<route>` answers **308 Permanent Redirect** to `/api/v1/<route>`, keeping the query
string, and 308 rather than 301/302 so a client that follows it re-sends the body with the
same method: a `POST /api/auth/login` must not become a `GET`. The redirect runs before
every other middleware, so a legacy request is not counted against the rate limit, logged
as a request to a route the app serves, or refused by CORS: it is answered immediately.

The alias is permanent and is not itself deprecated. It exists so a client written against
the pre-versioning paths keeps working; new clients should call `/api/v1` directly.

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
3. Point the legacy `/api/*` alias at the newest version, and keep the previous version
   reachable at its own path for the whole support window.
4. Regenerate `apps/api/openapi.json`, run the contract, breaking and versioning suites.
5. Add the deprecation headers to the previous version, update this page and
   `CHANGELOG.md`, and send the owner the notice to forward.

## The versioning tests

`apps/api/test/api-versioning.spec.ts` proves the three claims this page makes:

- the real routes answer under `/api/v1` and the document says so;
- a legacy path answers `308` to the same route under the version, query string and method
  included, while `/api/docs`, `/health` and `/metrics` are not redirected;
- the URL major and the contract's major are the same number.
