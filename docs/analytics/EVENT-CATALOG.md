# Phase K — event catalogue and privacy design

الملخص بالعربي: القياس ده كله داخلي، على السيرفر بتاعنا، بدون أي أداة خارجية وبدون أي بيانات شخصية. مفيش IP، مفيش user-agent، مفيش كوكيز، مفيش نص بحث حر، ومفيش إيميل أو اسم. اللي بيتسجل هو: اسم الحدث، وقت الحدث، اللغة، شكل الصفحة (قالب المسار)، معرّف جلسة عشوائي بيتحول على السيرفر إلى بصمة مشفّرة تتغير كل يوم، وخصائص محدودة لكل حدث (أرقام ونعم/لا وقيم من الكتالوج). التفاصيل تحت.

Status: implemented on branch `feat/phase-k-analytics`, awaiting the owner's review and merge.
Scope: Stage 1, Phase K (measure the ten core events, document them, prove they are not duplicated,
carry no unnecessary personal data, aggregate into reports, and cost the site nothing at runtime).

## 1. What is measured, and where it comes from

Ten events are declared. An event name that is not in this table cannot be stored: the API rejects
it and the table's `CHECK` constraint refuses it.

| #   | Event              | Fires when                                      | Properties (closed set)                                                                                     | Wired in this PR                                                                      |
| --- | ------------------ | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| 1   | `catalog_view`     | The catalogue page renders                      | `result_count` (int), `filtered` (bool)                                                                     | Yes — `apps/web/src/components/CarsBrowser.tsx`                                       |
| 2   | `search_performed` | A search is executed                            | `query_length` (int), `result_count` (int), `surface` (`header`\|`catalogue`)                               | Declared, **not wired**: `main` has no search UI                                      |
| 3   | `filter_applied`   | A catalogue filter is applied                   | `filter` (`make`\|`market`\|`fuel`\|`transmission`\|`body_style`\|`year`\|`sort`), `value` (catalogue slug) | Yes — `VehicleFilters.tsx` submits a GET form, `TrackCatalogue.tsx` reports it        |
| 4   | `vehicle_view`     | A vehicle page opens                            | `vehicle_id` (uuid from our catalogue)                                                                      | Yes — `apps/web/src/app/[locale]/cars/[id]/page.tsx`                                  |
| 5   | `compare_started`  | A comparison is opened                          | `surface` (`studio_compare`\|`car_page`), `vehicle_count`, `vehicle_id` (optional)                          | Yes — `CompareFromParams.tsx` (the two-build compare page)                            |
| 6   | `garage_save`      | A vehicle is saved to / removed from the garage | `vehicle_id`, `action` (`add`\|`remove`)                                                                    | Declared, **not wired**: `main` has no garage (PR #81 adds favourites, not merged)    |
| 7   | `studio_start`     | The studio viewer is activated                  | `webgl` (bool), `vehicle_id` (optional)                                                                     | Yes — `StudioLaunch.tsx`                                                              |
| 8   | `design_created`   | A design is created                             | `vehicle_id`, `slots_changed` (int)                                                                         | Declared, **not wired**: `main` has no build-creation endpoint                        |
| 9   | `share_created`    | A link or design is shared                      | `surface` (`studio`\|`build`\|`vehicle`), `channel` (closed list)                                           | Declared, **not wired**: `main` has no share control                                  |
| 10  | `auth_event`       | Registration or sign-in completes               | `action` (`register`\|`login`), `result` (`success`\|`failure`)                                             | Login yes — `LoginForm.tsx`. Registration **not wired**: `main` has no register route |

"Declared, not wired" means the contract, the storage, the report and the tests already accept the
event, and the exact place to call `track(...)` is named in the table. The event cannot appear in a
report until the feature it measures exists. Nothing here invents traffic to fill a gap.

## 2. What is never collected

| Never stored                    | Why, and where it is blocked                                                                                                                                                                                                                                             |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| IP address                      | Never written. The API logs `method` and `url` only (`apps/api/src/common/logger.ts`), the ingest route does not read `req.ip`, and the test `stores no IP address and no user agent` proves a request carrying `X-Forwarded-For` leaves no trace in the row or the log. |
| User agent / device fingerprint | Same test. The collector does not read `navigator.userAgent`.                                                                                                                                                                                                            |
| Cookies                         | The collector sets none. The ingest route ignores cookies; a cookie header is not stored (same test).                                                                                                                                                                    |
| Search text                     | `search_performed` has no `query` property at all. Sending one is a `400 ANALYTICS_PROP_REJECTED`, not a silent drop.                                                                                                                                                    |
| Email, name, phone, account id  | `auth_event` carries only `action` and `result`. No property in any event accepts a free string.                                                                                                                                                                         |
| Full URL / query string         | The browser sends a route _template_ (`/cars/[id]`); the API rejects anything that is not a path, and the table's `CHECK` refuses `?`.                                                                                                                                   |
| Cross-day identifier            | The session hash is keyed by a salt derived from the day (see §3), so today's hash cannot be joined to yesterday's.                                                                                                                                                      |

Anything a person could type is excluded by shape, not by convention: every property is an int, a
bool, an enum from a fixed list, a uuid from our own catalogue, or a lowercase slug. Props are also
capped at 512 bytes at the database level.

## 3. The one identifier, and why it is not a person

```
browser:  sessionId  = random, kept in sessionStorage (dies with the tab)
API:      day        = the reporting day (default Africa/Cairo)
          salt       = HMAC-SHA256(ANALYTICS_SALT_SECRET, "analytics-salt:" + day)
          stored     = HMAC-SHA256(salt, sessionId)[0..16]        -- 16 bytes, `session_hash`
```

- The raw `sessionId` never reaches the database, so it cannot be recovered or reused.
- The salt is derived, never stored. Tomorrow's salt is a different value, so the same visitor gets
  a different hash tomorrow: no cross-day profile can be built from this table, by us or by anyone
  who obtains a dump.
- Rotating `ANALYTICS_SALT_SECRET` severs every stored hash from every future one.
- Consequence, stated plainly: a _returning visitor rate_ is not computable, and the report says so
  instead of guessing (`returning_sessions.available = false`). Getting one needs a stable
  identifier, which is an owner privacy decision, not a technical one (see §7).

## 4. Duplicates

Three independent guards, because a retried beacon is the most common way a page view is counted
twice:

1. **Client `once` key** — `track(..., { once: 'catalog' })` fires at most once per page load, so
   React's development double-invocation and a re-render cannot double count.
2. **Per-event id** — every event carries a fresh uuid (`eventId`). A retry reuses it.
3. **Unique index** — `UNIQUE (session_hash, event_id)`, with `ON CONFLICT DO NOTHING`. A retried
   batch returns `{ accepted: 0, duplicates: n }` and stores nothing new. The test
   `deduplicates a retried event` proves it against the real database.

## 5. Cost to the page

- No third-party script, no iframe, no pixel: the collector is a local module (~2 kB of source,
  no dependencies) that is already in the client bundle of the pages that use it.
- Measured on this branch's build: `/[locale]/cars` 120 → **121 kB** first-load JS,
  `/[locale]/cars/[id]` 107 → **108 kB**, shared bundle unchanged at 103 kB. The budget gate
  (`apps/web/scripts/check-bundle-budget.mjs`) passes for all 21 routes.
- Events are batched and flushed 1.2 s later, or immediately on `pagehide` / a hidden tab, with
  `sendBeacon`. Nothing waits for a response: a failed send is dropped, never retried in a loop.
- The ingest route writes one `INSERT ... ON CONFLICT DO NOTHING` per batch of up to 20 events, and
  is rate limited (`ANALYTICS_RATE_LIMIT_PER_MINUTE`, default 60/minute per client).

## 6. Reading the numbers

Both surfaces call the same SQL function (`analytics_report(p_days, p_timezone)`), so a printed
report cannot disagree with the API.

- Internal CLI: `pnpm --filter @gap/db analytics:report --days 7` (Markdown), `--json` for machine
  output, `--purge 90` to delete raw events older than 90 days.
- Admin API: `GET /analytics/report?days=7`, admin role only (401 anonymous, 403 for a signed-in
  non-admin; both are tests).

| Report section                             | Definition                                                                                                                                                                       |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `active_sessions_daily`                    | Distinct `session_hash` per reporting day. This is _sessions_, not people: one visitor in two tabs is two sessions, and the same visitor tomorrow is a different hash by design. |
| `totals.events_by_name`                    | Raw event counts per name in the window.                                                                                                                                         |
| `vehicles.viewed` / `.compared` / `.saved` | Top 10 by `vehicle_id` for `vehicle_view`, `compare_started`, and `garage_save` with `action = add`.                                                                             |
| `studio`                                   | Studio starts, sessions that started it, designs created, sessions that created one, and `design_rate` = design sessions / studio sessions.                                      |
| `catalogue`, `searches`, `filters`         | Catalogue views and sessions; searches and how many returned nothing; which filter values were used.                                                                             |
| `auth`                                     | `<action>_<result>` counts, e.g. `login_success`, `login_failure`.                                                                                                               |
| `returning_sessions`                       | Always `available: false` with the reason. See §3.                                                                                                                               |

## 7. Decisions this phase leaves to the owner

1. **No external analytics vendor.** Not implemented, by instruction. If one is ever considered, it
   needs a privacy review and the owner's explicit approval first: it would send visitor data to a
   third party, which the current design does not do at all.
2. **Returning-visitor rate.** Needs a stable identifier (a random id in `localStorage`, opt-out
   switch on the site). That is a privacy trade-off the owner should choose, not something to slip
   in. Until then the report says it is unavailable.
3. **Retention.** Default 90 days of raw events (`ANALYTICS_RETENTION_DAYS`), purged by
   `purge_analytics_events()`; nothing schedules the purge yet. A weekly purge needs a decision on
   where it runs (a cron on the API host, or a scheduled job), and no hosting exists yet.
4. **Switching collection off.** `ANALYTICS_ENABLED=false` stops every write immediately and the
   report stays readable. A visitor-facing opt-out page is not built; Do Not Track and Global
   Privacy Control are already honoured by the collector.
5. **A visual dashboard page** inside `/admin` is not built: the site's look is the owner's call
   (see `build-workflow`), and a new admin screen is a design change. The CLI and the admin API
   deliver the same numbers today.

## 8. Adding an event later

1. Add the name and its properties to `apps/api/src/analytics/events.ts` (closed sets only).
2. Add the name to the `CHECK` list in a new migration (never edit 0017).
3. Call `track('name', {...}, { once: 'key' })` at the point in the UI that the event describes.
4. Add the event to the report function if it needs its own section.
5. Add one API test (a rejected property) and one e2e assertion on the real page.

The catalogue form always serializes every field, so two rules decide what is reported
(`apps/web/src/lib/catalogue-events.ts`):

- empty fields are dropped, and a value is only reported when it looks like a catalogue slug,
  so free text can never be reported as a filter;
- the form field `bodyStyle` is reported as `body_style`, and the default `sort=relevance` is
  not reported and does not make a page count as filtered, because nobody chose it.
