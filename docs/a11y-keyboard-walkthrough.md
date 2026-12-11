# Keyboard-only walk-through checklist

> **خلاصة عربية:** قائمة تنقّل بلوحة المفاتيح فقط لكل صفحة، بعلامات PASS وPENDING، وما بقي يحتاج تجربة على جهاز حقيقي.

Status labels: PASS (verified in the cited evidence), FAIL, PENDING (not yet walked).
Environment: headless Chromium with SwiftShader (software WebGL). A PENDING-REAL-DEVICE
label means the step still needs a walk on a physical phone (owner task, see
docs/REAL_DEVICE_SHEET.md).

## Home (/ar and /en)

| #   | Step                | Expected                                                          | Status                                                    |
| --- | ------------------- | ----------------------------------------------------------------- | --------------------------------------------------------- |
| H1  | Tab from page load  | Focus lands on the skip link / first nav item, visible focus ring | PASS (focus-visible styles added in P1, evidence g-focus) |
| H2  | Tab through nav     | Every link reachable, order follows reading order (RTL on /ar)    | PENDING-REAL-DEVICE                                       |
| H3  | Enter on a nav link | Navigates                                                         | PENDING-REAL-DEVICE                                       |
| H4  | No keyboard trap    | Tab cycles past footer back into the page                         | PENDING-REAL-DEVICE                                       |

## Cars list (/ar/cars, /en/cars)

| #   | Step                  | Expected                               | Status              |
| --- | --------------------- | -------------------------------------- | ------------------- |
| C1  | Tab through car cards | Each card link focusable, visible ring | PENDING-REAL-DEVICE |
| C2  | Enter on a card       | Opens the car detail page              | PENDING-REAL-DEVICE |

## Car detail (/ar/cars/[id])

| #   | Step                                           | Expected                                              | Status                                           |
| --- | ---------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------ |
| D1  | Tab through spec list and source links         | All interactive elements reachable with visible focus | PENDING-REAL-DEVICE                              |
| D2  | Source link opens in new tab and keeps context | Link has discernible text                             | PASS (axe: 0 serious violations on detail pages) |

## Studio (/ar/studio)

| #   | Step                           | Expected                                                  | Status                                                |
| --- | ------------------------------ | --------------------------------------------------------- | ----------------------------------------------------- |
| S1  | Tab to paint swatches          | Each swatch is a real button with an Arabic/English label | PASS (P1 commit f6f4879)                              |
| S2  | Enter/Space on a swatch        | Paint changes                                             | PASS (P1)                                             |
| S3  | Arrow keys on the canvas       | Orbit rotates (keyboard fallback for drag)                | PASS (P1: arrow-key orbit handler, evidence c-studio) |
| S4  | Tab to quality override        | High/Med/Low select focusable and operable                | PASS (P1)                                             |
| S5  | Focus visible on every control | focus-visible CSS                                         | PASS (evidence g-focus)                               |
| S6  | WebGL canvas itself            | Not focusable by default; controls drive it (no trap)     | PASS (P1)                                             |

## How to re-walk

1. `pnpm --filter @gap/api start` and `pnpm --filter @gap/web start`.
2. Unplug the mouse. Load each URL. Walk the steps with Tab / Shift+Tab / Enter / Space / Arrow keys.
3. Record each row PASS or FAIL with a screenshot. Do not mark PASS without a screenshot (owner rule).
