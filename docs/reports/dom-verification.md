# DOM verification — no project-generated picture on the public routes

**Verdict:** PASSED — no project-generated picture on any measured route

|                                           |                                                                     |
| ----------------------------------------- | ------------------------------------------------------------------- |
| Run started                               | 2026-12-11 20:44:22Z (11/12/2026, 22:44:22 Africa/Cairo)            |
| Run finished                              | 2026-12-11 20:44:44Z (11/12/2026, 22:44:44 Africa/Cairo)            |
| Site under test                           | `http://127.0.0.1:3000` (production build, `next start`)            |
| API the site read                         | `http://127.0.0.1:4000`                                             |
| Build served                              | `e56933929f421efb0223c3a059d59837190a3f3e`                          |
| Browser                                   | Chromium via Playwright, 1280×900                                   |
| `data-generated` attribute on this branch | absent — it arrives with PR #143, so the path test carried this run |

## Routes measured

Every `<img>` in the live DOM was counted, on every page of the grid (the catalogue paginates at 6 cards), after hydration and after the market filter had been applied.

| Route                | HTTP | Pages walked | Cards | `<img>` | Images under `/cars/` | `data-generated="true"` | Placeholder tiles | State  | Result             |
| -------------------- | ---- | ------------ | ----- | ------- | --------------------- | ----------------------- | ----------------- | ------ | ------------------ |
| `/ar/cars`           | 200  | 19           | 111   | 0       | 0                     | 0                       | 111               | —      | pass (0 generated) |
| `/en/cars`           | 200  | 19           | 111   | 0       | 0                     | 0                       | 111               | —      | pass (0 generated) |
| `/ar/cars?market=eg` | 200  | 1            | 0     | 0       | 0                     | 0                       | 0                 | search | pass (0 generated) |
| `/ar/cars?market=EG` | 200  | 3            | 16    | 0       | 0                     | 0                       | 16                | —      | pass (0 generated) |
| `/ar/cars?market=sa` | 200  | 1            | 0     | 0       | 0                     | 0                       | 0                 | search | pass (0 generated) |
| `/ar/cars?market=SA` | 200  | 1            | 1     | 0       | 0                     | 0                       | 1                 | —      | pass (0 generated) |

## The layer under the DOM

`GET /vehicles` returned 111 configurations, 0 of them carrying an `imageKey` and 0 carrying a key under `/cars/`. The catalogue page builds its cards from this response, so a generated picture cannot appear on a card without appearing here first.

## How the check decides

- An image counts as project-generated when its resolved path starts with `/cars/`, or when the image or an ancestor carries `data-generated="true"`. The path test covers this branch; the attribute test is kept so the check still works once a generated row can live outside `/cars/`.
- The run fails (exit 1) when any route displays a generated picture, and also when a route cannot be measured at all: a route that could not be loaded is recorded as غير متحقق, not as a pass.
- The pager is walked to its last page, so the count is the whole catalogue, not the first six cards.
- A route that answers with the site’s own empty state is measured, not failed: zero cards is a real result when the page says so.

## Route list, as ordered and as measured

The market selector is a client-side URL filter (`?market=`) that `CarsBrowser` applies after mount, and it compares the URL value with the stored market code exactly. The catalogue stores uppercase codes, so the two market routes the order wrote in lowercase match no car and show the empty state. Both the route as written and the uppercase route are measured above; nothing was removed from the list.

- `/ar/cars` — the Arabic catalogue, unfiltered
- `/en/cars` — the English catalogue, unfiltered
- `/ar/cars?market=eg` — the order’s Egypt route, exactly as written. measured: matches no car: the catalogue stores the market code as EG and the filter compares the URL value exactly, so the page shows its empty state
- `/ar/cars?market=EG` — the Egypt market in the form the catalogue stores. adjusted from `/ar/cars?market=eg`: the order wrote the code in lowercase; the catalogue stores EG
- `/ar/cars?market=sa` — the order’s Saudi route, exactly as written. measured: matches no car for the same reason; the empty state is shown
- `/ar/cars?market=SA` — the Saudi market in the form the catalogue stores. adjusted from `/ar/cars?market=sa`: the order wrote the code in lowercase; the catalogue stores SA

## What this does not prove

- It measures the catalogue routes only, which is what the order names. The car detail page (`/cars/[id]`) and the studio are not on the list.
- It runs against a local production build reading a local database (PGlite through `scripts/dev-db.mjs`), not against the deployed site. Nothing was deployed in this phase.
- It proves the pictures are not displayed. It does not delete or convert them: the files and their licence rows stay where they are, which is what the order asks.
