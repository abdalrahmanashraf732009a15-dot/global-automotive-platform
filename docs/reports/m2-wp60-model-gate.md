# WP60 - the model gate after the owner's review (17 Dec 2026)

Order 060 Part G asks for up to 500 licensed 3D models. The owner looked at the first
four renders on 17 Dec 2026 and rejected all four, and in doing so set the acceptance
bar himself. This file writes that bar down so a later batch cannot drift back to
"CC0 is enough", and records what the bar actually leaves on Sketchfab and PolyPizza.

## The rule: four criteria, all of them together

A model may be attached to a car only if all four hold. They are the owner's words,
relayed by the main agent on 17 Dec 2026.

1. **Stock.** No race livery, no body kit, no aftermarket wheels, no sponsor marks, no
   "tuned" variant. The point of the studio is that the owner modifies the car himself,
   so a pre-modified model is useless to him.
2. **Realistic.** It has to look like the real car, not a hobby or 3D-print mesh. A model
   that reads as a 1:24 kit is rejected whatever its licence and triangle count.
3. **Interior present.** Seats, dashboard, steering wheel. Modifications come later and
   need interior geometry to work on.
4. **Free, and usable commercially.** No paid assets. Attribution is fine and is kept.
   Nothing that forbids commercial use: no CC BY-NC. CC BY-SA is acceptable if nothing
   better exists, with attribution.

Criteria 1 and 2 are judged by eye from a render of the downloaded file, never from the
provider's listing. Criterion 3 is machine-checked first (`hasInterior` in
`scripts/models/glb.mjs`, from interior mesh names) and confirmed by eye where the render
allows it. Criterion 4 is machine-checked (`licence.mjs`).

## What this does to the catalogue as it stands

The three models accepted on this branch, and the one waiting for review, all fail
criterion 2. They are 1:24 hobby and 3D-print meshes: thick panel gaps, flat paint,
simplified surfaces. The Porsche 992 GT3 R also fails criterion 1 outright, being a
race car with a sponsor livery.

| Model                              | Licence   | Why it fails the new bar                                   |
| ---------------------------------- | --------- | ---------------------------------------------------------- |
| Renault 12 Toros Sedan (1989) 1:24 | CC0-1.0   | realism: 1:24 print mesh                                   |
| Tofas Sahin (Fiat 131) 1:24        | CC0-1.0   | realism: 1:24 print mesh                                   |
| Renault 5 (1972) 1:24              | CC0-1.0   | realism: 1:24 print mesh                                   |
| 2024 Porsche 992 GT3 R             | CC-BY-4.0 | stock: race car, sponsor livery; and not visually reviewed |

Under the owner's rule the honest count on this branch is **0 accepted models**. The
catalogue rows are left exactly as they are for now: this file changes the rule and the
record, not the data. Marking them rejected is a separate change.

## The search under the new bar

Method: Sketchfab Data API, `downloadable=true` (that is the free subset), licence
filtered to `cc0`, `by`, `by-sa` only - never `by-nc`, `by-nd` - sorted by likes.

Queries, each run against all three licences, 24 results per call: `car`, `sedan`, `suv`,
`hatchback`, `pickup truck`, `classic car`, `car interior`, `realistic car`, `coupe`,
`van`. That is 30 searches.

| Stage                                                                                    | Count                                                            |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Unique downloadable results across the 30 searches                                       | 392                                                              |
| Whose name or tags read as a car (after dropping fantasy, cartoon, low-poly and scenery) | 158                                                              |
| Of those, with 60 or more likes                                                          | 111                                                              |
| Downloaded and inspected with `scripts/models/glb.mjs`                                   | 24 (2 more hit the download endpoint's 429 and were not retried) |
| Rendered and judged by eye (three-quarter front, neutral background)                     | 20                                                               |
| **Pass all four criteria**                                                               | **9**                                                            |
| Of those, inside the existing 250k real-time triangle ceiling                            | 2                                                                |
| Of those, inside the 500k hard ceiling                                                   | 3                                                                |

| Model (as listed)                       | Licence                   | Triangles | Realistic               | Stock                                      | Interior                                                                                                          | Verdict             |
| --------------------------------------- | ------------------------- | --------- | ----------------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- | ------------------- |
| FREE 1975 Porsche 911 (930) Turbo       | CC Attribution            | 241,260   | pass                    | pass                                       | yes - mirror, visor, seat and air freshener visible; dash reads black because the cabin surfaces are single-sided | PASS                |
| (FREE) 1972 Datsun 240k GT              | CC Attribution-ShareAlike | 1,949,144 | pass                    | pass                                       | yes - dash gauges, centre console, door cards                                                                     | PASS                |
| BMW M4 f82                              | CC Attribution            | 506,866   | pass                    | pass                                       | yes - red leather, steering wheel, dash, shifter                                                                  | PASS                |
| Toyota AE86 Sprinter Trueno Zenki       | CC Attribution            | 706,212   | pass                    | check - dark bonnet, may be a carbon panel | yes - dash, cluster, wheel, console, seats                                                                        | PASS (stock caveat) |
| 2022 Toyota Hilux                       | CC Attribution            | 982,533   | pass                    | pass                                       | yes - seats, headrests, dash                                                                                      | PASS                |
| [FREE] BMW M3 E30                       | CC Attribution            | 117,261   | pass                    | pass                                       | partial - red door cards visible, dash unlit                                                                      | PASS                |
| (FREE) Porsche 911 Carrera 4S           | CC Attribution-ShareAlike | 652,660   | pass                    | pass                                       | partial - vents, mirror, seat backs                                                                               | PASS                |
| Honda s800                              | CC Attribution            | 184,570   | pass                    | pass                                       | yes - dash, HONDA radio, gear lever, handbrake (open top)                                                         | PASS                |
| Toyota Corolla Levin AE92 GT APEX Kouki | CC Attribution            | 253,556   | pass                    | pass                                       | named parts only - steer__, FrontSeat_                                                                            | PASS                |
| Volvo S90 Recharge (Free)               | CC Attribution            | 3,273,670 | marginal - dull plastic | marginal                                   | named parts only - seats                                                                                          | FAIL (realism)      |

Rejected on realism, seen in the render: Audi R8 (wrong proportions, cheap surfacing),
Honda NSX 1990 (flat plastic, bad wheels), 1989 Chevrolet Suburban (semi-transparent,
low detail), Beetle/Fusca (toy), Jaguar XJ 2000 (flat), Fiat Punto GT (washed out), Honda
E (texture blotches across the body). Rejected on stock: Ford Mustang Shelby GT500
(reads as a widebody), and by name before download: Porsche 911 RWB, BMW E34 "stance
style", Lamborghini Huracan Twin Turbo, Brabus 800, Ford GT LM Spec II, Vintage Racing
Car, Hot Rod Pickup, Zombie Pickup. Nissan Skyline C110 rendered empty and was not judged.

**PolyPizza** does not change the answer. Its search page for `car` returns "138 results
for low poly Car", and the paid results at the top are Unity asset packs (Synty and
similar, $24-$74). Low-poly is its catalogue's premise, so it fails criterion 2 at the
source; the free tier cannot supply a photoreal car with an interior.

## The tension this exposes

The realism bar and the real-time triangle budget pull against each other. The nine that
pass are mostly heavy: five of them are between 650k and 3.3M triangles, which is a
download in the tens of megabytes and far past what a browser route should ship. Only the
BMW M3 E30 (117k) and the Honda s800 (185k) sit inside the 250k ceiling, and the Corolla
Levin AE92 (254k) is just over it.

So the honest headline is: free photoreal stock cars with interiors do exist on Sketchfab

- nine of them, all CC BY or CC BY-SA, attribution kept - but they are the exception, and
  most of them do not fit the studio's real-time budget as delivered. Serving them needs a
  decimated or LOD version, which is a decision about the budget, not about the licence.

## What was not judged

134 of the 158 car-like results were not downloaded or rendered, so they are unjudged,
not rejected. The nine above are what passed in the sample that was actually looked at;
the pool may hold a few more, and it is unlikely to hold many, because likes concentrate
on the models already inspected.

## Reproducing it

The search parameters, the inspection (`inspectGlb`) and the render harness are all in
the repo; the review is keyed by the file's sha256 in `data/models/reviews.json`, so a
re-download cannot inherit an old approval.

## The LOD pipeline, and the measured numbers (17 Dec 2026)

The main agent's decision: do not choose between quality and weight, do both. Every car
ships as two files - a decimated LOD for the catalogue grid, and the full mesh loaded only
when a visitor opens that car in the studio. The 250k triangle ceiling stays on the
first-load payload, not on the model a person is actively working on.

### The pipeline

`@gltf-transform/cli` 4.5.1, five passes, no custom code:

```
gltf-transform weld        in.glb  a.glb
gltf-transform simplify    a.glb   b.glb  --ratio R --error E
gltf-transform resize      b.glb   c.glb  --width N --height N
gltf-transform webp        c.glb   d.glb
gltf-transform quantize    d.glb   out.glb
```

Both extensions the output needs - `KHR_mesh_quantization` and `EXT_texture_webp` - are
read natively by three.js and by every current browser, so a LOD needs no extra decoder
and no extra JS on the route.

### Measured, six models that pass the four criteria

| Model                     | Full mesh              | Studio LOD (512px) | gzip        | Card LOD (256px)  | Card thumbnail |
| ------------------------- | ---------------------- | ------------------ | ----------- | ----------------- | -------------- |
| Porsche 911 (930) Turbo   | 241,260 tris / 22.0 MB | 126,687 / 3.46 MB  | 2.41 MB     | 65,483 / 1.86 MB  | 0.30 MB        |
| BMW M3 (E30)              | 117,261 / 14.0 MB      | 79,865 / 2.93 MB   | 1.75 MB     | 43,875 / 1.77 MB  | 0.40 MB        |
| BMW M4 (F82)              | 506,866 / 23.5 MB      | 296,664 / 7.76 MB  | 3.46 MB     | 220,242 / 6.37 MB | 0.43 MB        |
| Honda S800                | 184,570 / 16.6 MB      | 119,720 / 3.19 MB  | 2.41 MB     | 43,067 / 1.33 MB  | 0.44 MB        |
| Toyota Corolla Levin AE92 | 253,556 / 20.4 MB      | 137,534 / 4.55 MB  | 2.64 MB     | 85,263 / 3.11 MB  | 0.47 MB        |
| Toyota Hilux 2022         | 982,533 / 41.6 MB      | 279,746 / 7.99 MB  | 4.61 MB     | 198,764 / 6.16 MB | 0.38 MB        |
| **Total**                 | **138.1 MB**           | **29.9 MB**        | **17.3 MB** | **20.6 MB**       | **2.4 MB**     |

### What the numbers say

The textures are not the problem. After the 256px pass every texture in the Hilux card LOD
is between 178 bytes and 32 KB; the largest single texture is 32 KB. The size is geometry
and draw calls, and these Sketchfab cars are built from hundreds of separate parts - 84
nodes for the M3 E30, 555 for the Hilux, 1178 for the Honda E that was rejected.

That part structure caps decimation. A ratio of 0.04 on the Hilux (983k triangles) lands at
198,764 triangles, not the 40k the ratio asks for, because meshoptimizer cannot collapse a
mesh that is 555 disconnected pieces without wrecking each piece. `join` followed by
`palette` was measured as well and did not help: 6.79 MB against 6.16 MB. Getting a card
tier under a megabyte needs the parts welded into one mesh per material, which changes the
model and has to be judged by eye again, not just by a ratio.

### The card tier as decided

The grid does not need a GLB at all. The card image is a rendered PNG at 0.30-0.47 MB, which
is the smallest honest payload of the three tiers, and it is what the grid shows by default.
The card LOD (1.3-6.4 MB) is fetched only when a visitor opens or hovers a card, and the
full mesh (14-42 MB) only when the studio opens that car, behind the studio's loading state.

### First-load impact

A GLB is a static asset fetched by the route, not JavaScript, so adding these models does
not move the bundle-budget line: the studio route's first-load JS is unchanged and the
250k triangle ceiling it enforces is untouched. What a visitor downloads is bounded by what
they open - a PNG per card they see, a LOD per car they inspect, the full mesh per car they
enter. The one number worth putting in front of the owner is the full-mesh figure: 14-42 MB
per car in the studio is a real wait on a phone, and the loading state has to be honest
about it.

### Visual check at card size

The three most aggressively decimated card LODs (Porsche 930, BMW M4, Hilux) were rendered
at 480x300 and compared against their full-size renders. All three hold up: panel gaps stay
clean, the silhouette is intact, and the faceting is only visible on the Porsche's rear
haunch. The check was done on pixels, not on a triangle count.

### The rule, as decided (17 Dec 2026)

Three tiers, and the middle one is the default:

| Tier           | What loads                      | When                                                                       | Measured payload      |
| -------------- | ------------------------------- | -------------------------------------------------------------------------- | --------------------- |
| Catalogue grid | the rendered PNG only           | always                                                                     | 0.30-0.47 MB per card |
| Studio open    | the studio LOD (512px textures) | when a visitor opens a car                                                 | 2.93-7.99 MB          |
| Full mesh      | the undecimated GLB             | only behind an explicit high-detail control, labelled as heavier in the UI | 14.0-41.6 MB          |

No welding of parts into one mesh to force a card GLB under a megabyte: the measurement
showed it changes the model, and a model that has to be re-reviewed for a byte budget is
the wrong trade. The PNG on the grid already solves the first load.

### The interior survives the studio LOD

The interior is the point of the studio - it is what gets modified - so the decimation was
checked against it, not only against the silhouette.

| Model                     | Interior check on the studio LOD                                                                                                                                   |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| BMW M4 (F82)              | verified by eye: steering wheel with badge, dash, centre console, shifter, red leather and carbon trim all intact; 49,190 of 113,133 interior triangles kept (43%) |
| Honda S800                | verified by eye: dash, HONDA radio, gear lever and handbrake all present; leather grain slightly smoothed                                                          |
| Toyota Hilux 2022         | verified by eye: seats, headrests and dash intact; 95,675 of 344,709 interior triangles kept (28%)                                                                 |
| Toyota Corolla Levin AE92 | named interior parts keep 72% of their triangles (5,734 of 7,954); the cabin is not visible from the review camera                                                 |
| Porsche 911 (930) Turbo   | not verifiable in this viewer: the cabin renders unlit black on both the full mesh and the LOD. The ratio is conservative (0.5, 126,687 of 241,260 triangles kept) |
| BMW M3 (E30)              | same as above; ratio 0.85, 79,865 of 117,261 triangles kept                                                                                                        |

Two models therefore still need a look inside before they are attached to a car, in a
viewer whose interior surfaces are lit from inside. The other four are settled.

The M4 and Hilux keep only 43% and 28% of their interior triangles and still read as intact,
which is the useful lesson: triangle share is not the measure of whether an interior can be
edited. The seats and dashboard that survive are the ones the camera sees.

## Where a model file lives: the manifest contract (17 Dec 2026)

The catalogue will reach 2-3 GB of LODs, which cannot live in git, so the studio no longer
assumes a model is a file under `apps/web/public/models`. The manifest carries the location:

- `baseUrl` at the root is an optional prefix (Hugging Face hosting, not a paid CDN). With
  no `baseUrl` the files resolve under `/models/` exactly as before, so the handful of
  models already committed keep working unchanged.
- An entry may carry `url` instead of relying on `file` + `baseUrl`; an absolute entry url
  wins over the prefix.
- `sha256` and the licence record ride along on the entry and are passed through untouched.

`assetUrl(entry, manifest)` in `apps/web/src/lib/asset-manifest.ts` is the single place that
decides the URL, and the studio viewer asks it before loading. No host is hardcoded in the
app: the sourcing agent owns the manifest, the studio owns reading it. A relative `url` is
refused at parse time so a typo cannot silently become a local path.

Still assuming a local path: `MeasureRunner` (the measurement harness), which fetches the
committed coupe on purpose. It is not the studio viewer and is left as it is.

## Removal record: the three CC0 models, 17 Dec 2026

The owner rejected these three on 17 Dec 2026 in his own words: **"they look like toys, not
real cars"**. They were 1:24 hobby and 3D-print meshes, so they fail the realism criterion.
Their GLBs were removed from `apps/web/public/models` - 5.58 MB that also pushed the static
payload average past the 384 kB budget - and their catalogue rows now read `rejected`.

This is a correction with a trail, not a quiet deletion: every one of them can be
re-downloaded from the source below in a minute, and the reason and the decision are
recorded here and in `data/models/rejections.json`.

| Model                                      | Source                                                                                                 | Licence | Triangles | Why it was removed                                            |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------ | ------- | --------- | ------------------------------------------------------------- |
| Renault 12 Toros Sedan (1989) 1:24         | https://sketchfab.com/3d-models/renault-12-toros-sedan-1989-124-aff16ccc5954483784224bc4d776eccf       | CC0-1.0 | 73,016    | owner: "they look like toys, not real cars" - 1:24 print mesh |
| Tofaş Şahin (Fiat 131) 1:24 - 3D Printable | https://sketchfab.com/3d-models/tofas-sahin-fiat-131-124-3d-printable-b659e65f80bb4cf38c6756b7cc9ee244 | CC0-1.0 | 61,322    | owner: "they look like toys, not real cars" - 1:24 print mesh |
| Renault 5 (1972) 1:24 - High-Detail & STL  | https://sketchfab.com/3d-models/renault-5-1972-124-high-detail-stl-04355f610a4f4d01a0c85773c6018ab4    | CC0-1.0 | 49,676    | owner: "they look like toys, not real cars" - 1:24 print mesh |

The models that will actually ship come from the 1000-model catalogue work, with LODs and
size caps. This branch is the studio and the pipeline; it is not where models land.

## Enforced, not described (18 Dec 2026)

The owner's order: the stock and realistic gates have to run, not be written down. They now
do, inside `scripts/models/gate.mjs`, before the score and before any human review:

- `stockVerdict` rejects a listing or a mesh that names a body kit, widebody, aero or
  splitter kit, roll cage, race or competition build (GT3, GT4, LM, Le Mans, cup car, rally,
  time attack, drift car), a race livery or sponsor marks, a tuned/stance/bagged/restomod
  build, a tuner house (RWB, Liberty Walk, Brabus, Mansory, AMG Black Series) or an
  aftermarket wing. It reads the title, the tags, the mesh node names and the material
  names, because a body kit often shows up only in the geometry.
- `realismVerdict` rejects print and scale-model kits (1:24 and friends, STL, printable),
  low-poly, block-out, voxel, cartoon and toy meshes, and any file under 20,000 triangles.
- Both are hard failures: a rejected status that no score and no reviewer can lift. Five
  tests in `gate.test.mjs` cover them, including the two shapes the owner rejected by hand
  (a widebody listing and a 1:24 print mesh) and one that a plain stock car is untouched.

The patterns are deliberately narrow: "spoiler" alone is stock on plenty of cars, so only
the add-on forms match, and "sport" never matches at all.

## The count, and where it comes from (18 Dec 2026)

The 2024 Porsche 992 GT3 R is permanently rejected: it fails stock (a race car with a
sponsor livery) and realistic (pre-modified, not a car the owner can build himself). The
earlier approval rested on our report saying the checks had passed; that was wrong, and an
approval given on wrong information is not an approval. Its catalogue row is gone and the
rejection, with both codes and the owner's decision, is in `data/models/rejections.json`.

Counts, and they match each other:

| Where                                                         | Count |
| ------------------------------------------------------------- | ----- |
| `data/models/catalogue.json` rows                             | 0     |
| of those, accepted                                            | 0     |
| of those, pending review                                      | 0     |
| rejections with a recorded reason                             | 31    |
| `apps/web/public/models/asset_manifest.json` catalogue assets | 0     |

The manifest still lists six assets - `coupe`, `suv`, `test_sport_001`, `test_suv_001`,
`wheel-aero`, `wheel-spoke` - and those are the studio's own geometry, not catalogue models,
which is why the catalogue count and the manifest's catalogue count are both zero rather
than the manifest being empty.

## The mesh decides, the tag advises (18 Dec 2026)

The owner found the case the rule was missing: seven models carry a "low poly" tag from
their author while the mesh itself runs from 160,000 to 634,000 triangles. The tag is wrong
and the mesh is the truth, so a tag cannot be the verdict.

`realismVerdict` now works in this order:

1. **Weight first.** A file under 20,000 triangles is rejected on its own weight - that is
   a block-out, not a car.
2. **Then the marker, but only against a light mesh.** A low-poly, print or scale-model
   marker (low poly, lowpoly, block-out, voxel, cartoon, toy, 1:24 and friends, STL,
   printable) is a hard rejection only while the mesh is also under 100,000 triangles. That
   ceiling is written in the code as `REALISM_MARKER_CEILING`.
3. **A heavy mesh outranks its tag.** At or above the ceiling the marker is recorded but
   does not reject: the model goes to the visual review like any other, and the review is
   still mandatory before acceptance.
4. **No file, no verdict from a tag.** A marker with no inspected file does not reject on
   its own; the review decides.

Three tests pin it: a lowpoly tag with 500,000 triangles passes, a lowpoly tag with 12,000
rejects, and a 1:24 print marker rejects at 73,016 triangles but passes at 180,000. The gate
suite is 23 tests.

The same rule read against the 113-model catalogue manifest: before this change one model
was rejected - the Jeep Compass whose title says "Lowpoly" at 334,688 triangles. Under the
new rule that tag no longer rejects, and the count is 0 of 113 on metadata alone. The
visual review is what will decide the heavy ones, which is where that judgement belongs.

## A production bug found by a red CI run: the PII scrubber ate trace ids (18 Dec 2026)

The API tests on `1b4bf82` failed one test: `ErrorTracker` › "sends a scrubbed Sentry
envelope when a DSN is configured", at the assertion on `event.contexts.trace`, expected
`span_id: "3577221546520622"` and received `span_id: "[card]"`.

It was not a test flake. The PII scrubber (`apps/api/src/monitoring/pii.ts`) redacts any
16-digit run as a card number. A W3C span id is 16 hex characters, so a span id whose
characters are all digits - about one in 1900 - was rewritten to `[card]` on its way to
the error tracker. In production that means roughly one error report in 1900 arrived at
Sentry with its span id destroyed, breaking the link between the report and its trace. The
test was the only place it showed up, because a test is the only place that compares the
delivered id against the id it sent.

What changed, and what did not:

- `scrubDeep` now takes the field name of the value it is scrubbing. A value under
  `trace_id` / `traceid` / `span_id` / `spanid` / `parent_span_id` / `parentspanid` that is
  itself shaped like a trace id (16 or 32 hex characters) is passed through untouched.
- The exemption is narrow: it is a trace-id field holding a trace-id shape, nothing more.
  A card number in an error message is still `[card]`, and a value under `span_id` that is
  not trace-id shaped is still scrubbed. Everything else in the event is scrubbed as
  before.
- The card rule itself is unchanged: it is correct to mask a 16-digit run.
- The rule and its reason are written at the exemption in `pii.ts`, not only here.

Three tests pin it: `pii.spec.ts` keeps an all-digit `span_id` and `trace_id` inside
`contexts.trace` and `tags` while still masking a card in the message, and confirms the
exemption does not cover a non-trace-id value under a trace field name; `error-tracker.spec.ts`
sends an error with `spanId: "3577221546520622"` and asserts the delivered envelope carries
it unchanged. The test that failed now uses fixed ids, so its own input can no longer be
card-shaped.

## Order 068 (18 Dec 2026): the gates as execution, and the licence split

The order's eight items, and what each one changed. Nothing here is a description of a rule that
was already there: where the code already did the thing, the line says so and the evidence is the
test that fails without it.

**1. Stock and realistic are executed, not described.** The review record now carries the two
judgements as fields (`stock`, `realistic` in `data/models/reviews.json`), and `gate.mjs` reads them
inside `evaluate()`, after the hash check that binds a review to the file it judged:
a review that records `modified`, `toy` or `scale-model` is a rejection with code `stock` or
`realism`; a review that does not record them at all is incomplete and the model stays
`pending-review`. Nothing is accepted on a review that does not say these two things. Three tests
pin it in `scripts/models/gate.test.mjs` (modified -> rejected, toy -> rejected, missing -> pending),
and the missing case asserts the reason is not a judgement against the model.
The review page is `apps/web/src/app/[locale]/studio/reviews/page.tsx`: it renders the record as it
stands, and a review with no recorded judgement shows "not recorded" rather than a default.

**2. Zero accepted rows.** `data/models/catalogue.json` holds 0 rows, and `validate-catalogue.mjs`
passes on it: 0 accepted, 0 pending, and the manifest's catalogue assets are 0. Nothing was changed
to make that true; it was already true after the 18 Dec rejections.

**3. The 992 GT3 R stays rejected**, on both gates (commit `fcbc18e`), with its reason in the
rejection log and in the removal record.

**4. The licence policy is split, and the database knows which half applies.**
`tools/licenses/license-policy-2d.json` keeps order 018 exactly (CC-BY-SA refused for images, video
and fonts); `tools/licenses/license-policy-3d.json` allows CC-BY-SA for model files, because the
studio publishes the author, the licence and the licence URL beside the model, so ShareAlike is met
rather than dodged. NC and ND stay refused in both halves. `license-policy.mjs` now loads both and
refuses to guess a scope: an unknown scope is an error, and a record's scope comes from its own
files (a record that lists a `.glb`/`.gltf`/`.bin` is 3D; an HDRI or a texture is still a 2D
still).
The database carries the split as `asset_licenses.license_scope` (migration
`0042_licence_scope.sql`, number reserved in `docs/migrations-numbering.md` in the same change).
`license_type_is_allowed(type, scope)` and `license_type_is_refused_for(type, scope)` replace the
single-argument versions, `license_is_approved()` reads the row's own scope, and `license_guard()`
refuses a licence attached to the wrong kind of asset - a 3D licence cannot back a 2D image, so a
ShareAlike licence cannot reach one by being marked `3d`. Existing rows default to `2d`, so every
pre-068 row keeps the verdict it had; the migration marks `3d` only the licences a 3D asset already
references, which is derived from the data rather than guessed.
Plan and rollback: the migration carries a written plan and a down section that restores 0018
exactly (same functions, same constraint, same guard, column dropped). The rollback is exercised by
`pnpm db:rollback:test`, which migrates up, down and up again and compares a schema fingerprint -
that runs in the CI job `Database (migrations, 87 constraint tests, rollback, seed)`, whose name is
unchanged. I could not run it locally: my sandbox has the PostgreSQL client and no server binaries,
so the CI job is the test of record for this migration.
Three new database tests assert the split against a real migrated database: a verified 3D
CC-BY-SA licence is approved, the same type in `2d` is refused by the constraint, NC/ND are refused
for `3d` too, and the guard refuses both wrong-kind attachments.

**5. Mercedes is off the block-list (decision 064).** `scripts/models/brand.mjs` exports an empty
`BLOCKED_BRANDS` with the decision and the replacement rule written at it; the credit is what
replaces the block. The four rejections that the block produced keep their reason and their date in
`data/models/rejections.json`, with a `note_decision_064` field that says the rule changed and names
them as the rows to re-evaluate. No row was re-scored, re-dated or deleted.

**6. The credit sits beside the model.** `apps/web/src/lib/model-credit.ts` reads the licence
register the gate already uses (`docs/licenses/3d-models.json`), and `StudioViewer` renders the line
directly under the stage for the selected model, at body size (0.875rem) in the page's own
foreground token so it is as readable in the dark studio theme as in the light one, with the licence
itself a link. The collapsed credits list stays. A model with no register record renders no credit
rather than an invented one, and a test fails if any vehicle the viewer can select has no credit.
The register writes `test-sport-001` while the viewer selects `test_sport_001`, so ids are compared
with separators removed; a test pins that too.

**7. Formatting.** `prettier --write` on `data/models/reviews.json` and this report; `format:check`
is part of the CI lint job.

**8. #255 was not touched.**

One honest note about the review record: the three reviews on file were written before the two
judgements existed, and they say so (`"stock": "not-recorded"`, `"realistic": "not-recorded"`, with a
sentence in each note). They are reviews of print/scale kits that are already rejected, so nothing
turns on them, and the gate treats them as incomplete rather than as passes. A new review has to
record both judgements before its model can be accepted.

**Where the platform name still lives (order 068 §15).** The order refuses "Global Automotive
Platform" in the header and the footer. Both are now VISION only: the header lockup renders the
mark with no tagline element, and the footer carries none. The string remains in places the order
does not name, and they are left as they are so a reviewer is not surprised by them: `README.md`,
`apps/api/openapi.json` (the API title), the DBML/schema documents, and the archived CI and
Lighthouse logs under `docs/evidence/`. None of them is rendered on a page.
