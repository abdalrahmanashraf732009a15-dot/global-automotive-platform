# Search and locale: two different things, measured separately

Arabic search can fail for two unrelated reasons, and a report that mixes them sends the fix to
the wrong layer. This note keeps them apart, records what was measured, and says where each
one is checked.

## 1. The database's ctype (a property of the database, not of the request)

`pg_trgm` asks the database's ctype which characters are alphanumeric. On a database created
with `C` or `POSIX` it extracts no trigrams from Arabic, so `%` is false for every Arabic pair
and the fuzzy path is dead; nothing errors, and the search falls back to the substring path.
On a database created with a UTF-8 locale (`C.utf8`, `en_US.utf8`) it extracts them and the
fuzzy path works.

Measured on this tree (PostgreSQL 16.16, one vehicle configuration and one Arabic name for its
model inserted identically in both databases, same ids, `search_catalog(..., 'vehicles', 500)`):

| database ctype | `show_trgm('اكس-تريل')` | `اكس-تريل` | `اكس ترييل` | `اكسترييل` | `X-Trail` |
| -------------- | ----------------------- | ---------- | ----------- | ---------- | --------- |
| `C`            | 0                       | 1 row      | 1 row       | **0 rows** | 1 row     |
| `C.utf8`       | 9                       | 1 row      | 1 row       | **1 row**  | 1 row     |

The rows returned for the printed name, the two-word misspelling and the English name are the
same ids on both databases: the substring path answers those. The difference is exactly the
single-word misspelling, which only the trigram path can answer. That is why a database created
with the wrong ctype is a silent quality loss and not an error, and why it is a separate check
from anything about the request.

## 2. The locale a client asks in (a property of the request)

The catalogue list endpoint reads no locale at all:

- `GET /vehicles` takes `q` and the filter parameters; the `ListVehiclesDto` has no locale
  field, and the validation pipe runs with `whitelist` and `forbidNonWhitelisted`, so
  `?locale=ar-EG` is refused with 400 instead of being silently ignored.
- No handler reads `Accept-Language`; nothing in `apps/api/src` does.
- The Arabic names the search matches come from `translations` with `locale_code = 'ar'`
  whatever the request says (`packages/db/migrations/0011_search_functions.sql`).

So the same Arabic query returns the same cars in every request locale, and that is the
property `apps/api/test/search-locale.spec.ts` pins through the real endpoint: `en`, `ar`,
`ar-EG` and `fr` in `Accept-Language`, one Arabic query and one English query, the same
non-empty id set and the same total in each, plus the 400 on `?locale=`.

## 3. The locales this tree declares

- Database: `locales` holds `ar` and `en` (`packages/db/migrations/0016_translations.sql`), and
  `translations.locale_code` references it, so `ar-EG` cannot be stored as a translation
  locale without adding a row.
- Web: `apps/web/src/i18n/routing.ts` declares `['en', 'ar']` with `defaultLocale: 'en'`, and
  `apps/web/src/i18n/request.ts` answers an unknown request locale with the default. A visitor
  asking for `ar-EG` therefore gets the default locale's messages: a message-selection
  question in the web layer, not a search question, and not a database locale.

## 4. What is checked where

- `apps/api/test/search-locale.spec.ts` - the request-locale property, through `GET /vehicles`.
- The database-ctype table above is a measurement, not a gate: the database a job runs against
  is created by its service definition, and changing it is an infrastructure change, not a
  code one.

## 5. Not measured here

The API test suite could not be executed in the environment this note was written in: the Nest
runtime is incomplete there (`rxjs` is present without its `dist` tree, and the `jest` bin is a
broken link), so the spec in section 4 has been written but not run. The measurement in
section 1 was run, on two databases created for it.
