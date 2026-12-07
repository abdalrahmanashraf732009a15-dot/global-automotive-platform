# Phase 7 — studio and 3D architecture audit (read-only)

Baseline: `main` = `8525b8b`. Read: `apps/web/src/components/StudioViewer.tsx` (992 lines),
`apps/web/src/lib/{glb-loader,lod-policy,asset-manifest,camera-presets,webgl,asset-approval}.ts`,
`apps/web/src/app/[locale]/studio/**`, `apps/web/public/models/asset_manifest.json`, `tools/3d/verify-lods.mjs`,
`docs/REAL_DEVICE_SHEET.md`, `docs/3d-spike.md`, `docs/3d-ktx2.md`. No browser and no GPU here, so nothing about
frame rate or rendering was measured by me; the only measured numbers in this document are the ones the owner's own
device run recorded on Dec 4, quoted as such.

## The architecture, as it is

- **Assets are described, not hardcoded.** `public/models/asset_manifest.json` carries, per asset and per LOD, the
  file, byte size, triangle count, primitive count, mesh node names with a role, bounds and anchors. It is generated
  by `apps/web/scripts/gen-asset-manifest.mjs` from the GLBs themselves. Six assets ship: `coupe`, `suv`,
  `test_sport_001`, `test_suv_001`, `wheel-aero`, `wheel-spoke`.
- **Loading is a module, not a blob.** `lib/glb-loader.ts` owns byte progress, a real error on parse failure, and a
  `disposeObjectDeep` that walks geometry, materials and thirteen texture slots on a swap. That is the part that leaks
  in most Three.js apps, and here it is deliberate.
- **LOD choice is a pure function** over device hints (`chooseInitialLod`), with the thresholds openly labelled
  PROPOSED, NOT MEASURED in the source.
- **Budgets are enforced in CI**: `node tools/3d/verify-lods.mjs` runs in the `quality` job on every push.
- **Placeholders are labelled in the UI**, as the owner required: `studio/page.tsx` filters the manifest for
  placeholder assets and renders them with `data-placeholder="true"` and their ids in `data-placeholder-assets`.

## Findings

### S1 — the one real device run contradicts the initial-LOD rule (severity: high for the product, cheap to fix)

`chooseInitialLod` returns LOD2 (the smallest asset) for `effectiveType === '3g'`, before it ever looks at memory or
cores. The only real measurement in the repo is the owner's Galaxy A15 (SM-A155F, 8 GB, 8 cores, Mali-G57 MC2) on a
link the browser reported as **3g**, recorded in `docs/REAL_DEVICE_SHEET.md` — on the real-device page, not /studio/measure (12 s orbit, 1k HDRI, 240 px canvas: sheet items a to c), so it does not measure the shipping page. — **High LOD 60.2 median fps, p5 56.2,
36 178 triangles**; Medium 59.9; Low 59.9. The screen is 60 Hz, so those are cap-limited, but the sheet says it
plainly: the 30 fps rule was met "by a wide margin" at the _highest_ detail level on the _slowest_ link measured.

So the policy hands that exact device the lowest-quality car, on evidence that it could render the best one. The rule
that matters is data-saver, not 3g. A defensible re-tune: LOD2 only when `saveData` is true, when `effectiveType` is
`slow-2g`/`2g`, when the browser reports nothing, or when memory/cores are below 4; 3g alone should not force the
bottom rung.

The same sheet also records that High LOD cost 2 053 300 bytes and 4.6 s of fetch on that link, which is the real
argument for starting low: bytes, not frames. If the rule is really about download size, it should say so and use
`navigator.connection.downlink` or a byte budget, rather than a device class that the measurement already disproves.

### S2 — the asset manifest was unguarded; now it is checked, in both directions (severity: medium, **fixed on this branch**)

`asset-manifest.ts` says the manifest is "generated … so it cannot drift from what actually ships". Nothing ran the
generator in CI, so nothing checked that claim. I ran it: `node apps/web/scripts/gen-asset-manifest.mjs` rewrites the
file, and the regenerated manifest is **semantically identical** to the committed one — so there is no drift today. It
is not byte-identical, though: the generator emits compact JSON and the committed file is prettier-formatted, which is
exactly why a naive `git diff --exit-code` would have failed on the first CI run and been switched off by whoever hit
it.

Fixed on `sprint/vision-data-quality`: the `quality` job now runs the generator, formats its output with prettier, and
fails on any diff. Verified both ways here — clean tree: exit 0; a hand-edited `bytes` value committed to the manifest:
exit 1. The `bytes` field is what the studio uses for progress and what `verify-lods.mjs` budgets, so a silent drift
there is a real defect, not a cosmetic one.

### S3 — `StudioViewer.tsx` is 992 lines and eleven `useEffect` blocks (severity: medium, maintainability)

One component owns the renderer, the camera, orbit and the sine bob, LOD selection and upgrade, GLB loading with
progress and abort, paint and wheel swapping, the measure runner, compare mode, the WebGL fallback and the error
states. It cannot be unit-tested: the only tests that touch it are Playwright specs, so every regression in it is
found by a 4.5-minute browser job or by the owner.

The extraction that pays first is the one the file already hints at: `lib/glb-loader.ts` was pulled out and is the
cleanest module in the tree. The next three are the camera controller (orbit, bob, presets), the swap state machine
(paint, wheel, part) and the load lifecycle (idle → fetching → parsing → ready → failed, with abort). None of those
need a GPU to test; all of them currently need one.

### S4 — the pure LOD function has no unit test (severity: low)

`chooseInitialLod` is a pure function with a device-hint table, which is exactly the shape a `node:test` file tests in
milliseconds. Today it is covered only through `apps/web/e2e/lod-policy.spec.ts`, which needs a browser. The repo
already has the pattern (`messages-placeholders.test.mjs`, `check-phase.test.mjs`) and runs those in the `quality` job.
Adding `lod-policy.test.mjs` would make the S1 re-tune safe to do.

### S5 — placeholder geometry ships in the production bundle (severity: low, and it is labelled)

`test_sport_001.*.glb` and `test_suv_001.*.glb` (about 36 KB across three LODs) are in `public/models` and in the
manifest, so they are served by the site. They are labelled in the studio UI, which is what the owner asked for. The
risk is naming, not licensing: nothing distinguishes a placeholder from a real car except the `test_` prefix, and the
manifest has no `placeholder: true` field to carry the label into any future consumer (the compare page, the catalogue
thumbnail). Adding that field now costs nothing and makes the label a property of the asset rather than a filter in
one page.

## What is genuinely strong here, and worth not losing

- The device sheet is written by someone honest: it states in bold what the numbers are _not_ (not the shipping page,
  not a named head, not `/studio/measure`, a Drive-hosted file over a throttled link) and lists seven differences from
  the measure page. That is the standard the rest of this repo should be held to.
- `disposeObjectDeep` covers thirteen texture slots by name. Most projects miss half of them and leak on every swap.
- LOD budgets are a CI gate, not a convention.
- The manifest separates geometry from product data ("Product specs, prices and fitment rules are NOT here.
  PostgreSQL owns those"), which is the right boundary and the reason the two-universes problem is a data problem, not
  a studio problem.

## Not covered (phase 7 still open)

- Frame rate, memory, GPU behaviour and KTX2/HDRI loading: no browser, no GPU. `docs/3d-ktx2.md` describes the
  texture plan; nothing here verifies it.
- `apps/web/e2e/{studio,studio-launch-gate,studio-fallback,lod-policy}.spec.ts`: what they assert, and which studio
  states they never reach.
- `lib/camera-presets.ts` and the API's `camera-presets` module: read but not audited.
