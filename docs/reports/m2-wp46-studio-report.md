# WP46 — the studio (order 056), part 1: the 20 features

Branch `feat/m2-wp46-3d`, base `feat/vision-phase-a`. This report covers the feature work;
the sourcing pipeline and the first licensed batch are in `m2-wp46-models.md`, next to it.

## What is live

A new route, `/[locale]/studio/build`, is the configurator. The studio page the owner
approved (`/[locale]/studio`) is untouched: it is a design, and this is a working screen.

The viewer is the renderer; the panels are a separate client tree that drives it over
window events, the pattern `PresetButtons` already uses. That keeps three.js out of the
panel chunk and keeps one source of truth for what is on screen.

| Feature                   | State   | What it does                                                                 |
| ------------------------- | ------- | ---------------------------------------------------------------------------- |
| 3D view                   | live    | WebGL stage, LOD policy, WebGL fallback and context-loss handling, unchanged |
| 360 orbit                 | live    | OrbitControls drag, keyboard arrows, auto-fit on resize                      |
| Camera angles             | live    | Seven named presets, interior presets gated on interior geometry             |
| Inside and outside        | live    | One toggle between the exterior preset and the driver preset                 |
| Model switch              | live    | coupe, suv and the two test vehicles                                         |
| Body colours              | live    | Six finishes, applied to the body material                                   |
| Wheels                    | live    | Original, aero disc and five-spoke GLBs                                      |
| Lighting                  | live    | Studio and outdoor HDRI, plus a tone-mapping exposure slider (0.60–1.60)     |
| Interior view             | live    | Driver, dashboard and rear-seat cameras                                      |
| Interior colours          | live    | Six tints on the interior material the model ships with                      |
| Realistic render          | live    | One frame at 2x pixel ratio, read back as a PNG and offered as a download    |
| Save design               | live    | The design token is stored in this browser; the count is shown               |
| Share design              | live    | The whole design is the link (`?d=…`), copied to the clipboard               |
| Compare with the original | live    | Switches the stage to the factory car and lists every changed field          |
| Tyres                     | blocked | No licensed tyre geometry                                                    |
| Bumpers                   | blocked | No licensed part geometry with fitment data                                  |
| Grille                    | blocked | No licensed part geometry with fitment data                                  |
| Spoiler                   | blocked | No licensed part geometry with fitment data                                  |
| Body kits                 | blocked | No licensed part geometry with fitment data                                  |
| Seats and trim            | blocked | No separate seat or trim geometry                                            |

14 live, 6 blocked. A blocked feature is not a disabled control: its panel row names the
asset that would make it live, because a disabled dropdown still implies the choice
exists.

## Where the work lives

- `apps/web/src/lib/3d/studio-config.ts` — the design model, the 20-feature table, the
  link format (`encodeDesign` / `decodeDesign` / `diffDesigns`). Pure, no runtime imports,
  so its unit test loads it with `node --experimental-strip-types`.
- `apps/web/src/lib/3d/part-catalog.ts` — the wheels and lighting the viewer can load,
  and the declared-only categories with what each one needs.
- `apps/web/src/components/studio/` — `StudioConfigurator`, `StudioOptionGrid`,
  `StudioFeatureGrid`, `StudioBlockedPanel`, `StudioCompare`, `StudioRender`, `StudioShare`.
- `apps/web/src/components/StudioViewer.tsx` — additive only: an interior-material
  collection, an exposure effect, the interior tint effect, the `gap:set-design` /
  `gap:snapshot` listeners, the `gap:design-changed` / `gap:capabilities` broadcasts, and
  an optional `chrome={false}` so the build page does not show two sets of controls for
  one renderer. Every existing behaviour and e2e spec is unchanged.
- `apps/web/src/app/[locale]/studio/build/page.tsx` — the route, noindex like the studio.
- `apps/web/scripts/studio-config.test.mjs` — 12 tests: 20 features, the blocked set, the
  link round-trip, the rejected links, the clamp, the diff.
- `apps/web/scripts/wp46-shots.mjs` — the script that produced the screenshots in this
  report, so the pictures can be regenerated rather than trusted.

## Verification run here

- `pnpm --filter @gap/web typecheck` — clean.
- `pnpm lint` — clean.
- `pnpm format:check` — clean.
- `pnpm test:unit` — 142 pass, 0 fail (12 of them new).
- `pnpm i18n:check` — 1365 strings, identical keys in ar and en, no literal text.
- `pnpm check:bidi` — clean.
- `pnpm check:contrast` — 25 pairings pass.
- `pnpm --filter @gap/web build` — compiles; `/[locale]/studio/build` is 5.85 kB, 109 kB
  first load, with the viewer in its own chunk.
- Browser run (headless Chromium, SwiftShader WebGL): the page renders, the 20 rows are
  present, 6 blocked categories, the stage canvas is 745x520, each live feature was driven
  and captured, the Arabic page lays out right-to-left, the render export returns a PNG.

Not run here: the Database job and the API job (no Postgres or API in this environment),
and the hosted CI run — that is the authoritative result once the PR is up.

## Decisions worth a reviewer's attention

1. **The count is 20 by including the model switch.** The order's acceptance criterion is
   "20/20 features"; the brief I was given names 19 (six existing, thirteen new). I built
   all 19 and counted the existing model switch as the twentieth rather than inventing a
   feature. If the order enumerates something else, that row is the one to replace.
2. **Seats and trim is blocked, not merged into interior colours.** The coupe ships one
   interior material, so a "seat colour" and an "interior colour" would be the same
   operation under two names. One live feature and one honest gap beats two that pretend.
3. **A blocked category stores no value in the design.** The link carries only fields the
   renderer reads, so a shared design can never claim a spoiler that was never fitted.
4. **`chrome={false}` is a new optional prop on the viewer.** Default true, so the studio
   replica and every existing spec see exactly what they saw before.

## The second half of the order

The sourcing pipeline, the licence gate and the first batch are in
`docs/reports/m2-wp46-models.md`: 3 accepted models out of 171 candidates, with the
rejection log and the estimate for 500. The 500 themselves are the supervisor's decision
and are not started.
