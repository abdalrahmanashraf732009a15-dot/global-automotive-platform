# WP46 — axe findings on /studio/build, and what fixed them

Order 058, item B.2. The axe job (`axe over every page ar + en`) walks the app's routes and
picked up `/[locale]/studio/build` when it was added. It reported a serious violation in
both locales.

## What was found

Run with the same rule set the job uses (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`,
`wcag22aa`), axe-core in headless Chromium, against the built app.

| Locale | Rule              | Impact  | Target                          | Nodes |
| ------ | ----------------- | ------- | ------------------------------- | ----- |
| en     | `definition-list` | serious | `dl` (the compare panel's list) | 1     |
| ar     | `definition-list` | serious | `dl` (the compare panel's list) | 1     |

axe's message: "When not empty, element does not have at least one `<dt>` element followed
by at least one `<dd>` element."

## Cause

`StudioCompare` rendered its list as a `<dl>` in both states. With changes, each row is a
`<div>` holding a `<dt>` and a `<dd>`, which is a valid definition list. With **no** changes
— which is what a visitor sees on load, and therefore what axe saw — it rendered a lone
`<dd>` inside the `<dl>` and nothing else. One `<dd>` with no `<dt>` is not a definition
list; it is a paragraph wearing a definition list's markup.

The empty state is prose ("This is the factory car: nothing has changed yet."), so it is
now a `<p>` and the `<dl>` is not rendered at all. The populated state keeps its
`<div>`-wrapped `<dt>`/`<dd>` rows, which are valid and unchanged.

No rule was disabled, no route was added to an exclusion list, and nothing was hidden from
axe. The fix is one element in one component.

## Re-run after the fix

| Page state                                                           | Violations | Rules passed |
| -------------------------------------------------------------------- | ---------- | ------------ |
| `/en/studio/build`, as loaded                                        | 0          | 27           |
| `/ar/studio/build`, as loaded                                        | 0          | 27           |
| `/en/studio/build` with two changes applied (populated compare list) | 0          | 29           |

The third row matters: axe only ever sees the state a page loads in, so the populated
`<dl>` was audited by driving the page before running axe, not assumed correct because the
default state passed.

## Other gates on the same head

- `pnpm lint`, `pnpm format:check` — clean.
- `pnpm --filter @gap/web typecheck` — clean.
- `pnpm test:unit` — 142 pass.
- `pnpm i18n:check` — 1365 strings, ar and en identical, no literal text in a component.
- `pnpm check:bidi` — clean.
- `pnpm check:contrast` — 25 pairings pass.
- `node apps/web/scripts/check-bundle-budget.mjs` — 36 routes within baseline + 8 kB;
  `/[locale]/studio/build` registered at its measured 109 kB.
- `pnpm test:models`, `pnpm validate:models` — 14 gate tests pass, 3 catalogue rows valid.
