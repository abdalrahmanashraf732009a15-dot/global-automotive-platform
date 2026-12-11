# Real-device 3D measurement sheet (Stage 03)

> **خلاصة عربية:** ورقة قياس الاستوديو على أجهزة حقيقية في المرحلة 03: خطوات القياس على أندرويد وآيفون ولابتوب، وتسع جولات مسجّلة على جهاز المالك فقط.

Emulated numbers cannot prove real GPU performance (the Stage 02 spike got 1
to 54 fps in software rendering). This sheet is how the owner collects the real
numbers on three devices: an Android phone, an iPhone (Safari) and a laptop.

**Real-device fps on `/studio/measure` is verified on one device only.** Nine runs on the owner's Galaxy A15 at
`8525b8b` are recorded below, three per detail level. The iPhone and laptop rows are still open, and the older
real-device-page run further down is a different harness and does not fill them.

## Steps (same on every device)

1. Open the site on the device, then go to `/<ar-or-en>/studio/measure`
   (the page is not in the nav; type the address).
2. Keep the page open and untouched. It runs a 30 second scene for each LOD
   (about 90 seconds total) and then shows a JSON result plus a summary.
3. Tap **Copy result as JSON** and paste it into the table below (or send it
   back as a message).
4. After the first load the page works offline, so a patchy connection does
   not skew load times on repeat runs.

Tips: charge above 30% or plug in, close other apps, let the phone cool between
runs, and note anything unusual (throttling, low-battery mode) in the table.

## Fill-in table

| Device (model + OS version) | Browser    | LOD    | median fps | p5 low fps | frame time p95 (ms) | load (ms) | notes |
| --------------------------- | ---------- | ------ | ---------- | ---------- | ------------------- | --------- | ----- |
| Android: ________           | Chrome ___ | High   |            |            |                     |           |       |
| Android: ________           | Chrome ___ | Medium |            |            |                     |           |       |
| Android: ________           | Chrome ___ | Low    |            |            |                     |           |       |
| iPhone: ________            | Safari ___ | High   |            |            |                     |           |       |
| iPhone: ________            | Safari ___ | Medium |            |            |                     |           |       |
| iPhone: ________            | Safari ___ | Low    |            |            |                     |           |       |
| Laptop: ________            | ____ ___   | High   |            |            |                     |           |       |
| Laptop: ________            | ____ ___   | Medium |            |            |                     |           |       |
| Laptop: ________            | ____ ___   | Low    |            |            |                     |           |       |

The three Android rows are answered by the recorded `/studio/measure` run below. It reports one median and one
frame-time range across the nine measurements rather than a figure per level, so the cells stay blank here and the
figures live in that section.

The JSON also carries the GPU string, user agent, device pixel ratio, screen
size and a battery hint, so one paste per device is enough.

## Recorded runs

### Android: `/studio/measure` at `8525b8b` (nine runs, three per LOD)

Samsung Galaxy A15 (SM-A155F), Chrome 158.0.0.0, Mali-G57 MC2 through ANGLE, 90 Hz panel. On /studio/measure at build 8525b8b4c18edcd13fd02e0564873cd7418bb0f2, three consecutive runs covering all three detail levels (36,178 / 13,237 / 5,450 triangles; 2,053,300 / 794,132 / 360,840 bytes) each held the display refresh rate: median 90.1 fps in all nine measurements, frame-time p95 between 12.6 and 13.0 ms, 2,594 to 2,684 frames per 30 second level. The device is not GPU-bound on this scene at any detail level. The measurement is refresh-capped and does not measure headroom above 90 fps or the relative cost of the three levels.

**One figure, not two.** This harness derives `p5Fps` as `1000 / frameTimeP95Ms`, so the two are the same number and
only the frame-time p95 is quoted. **Not comparable to the older real-device-page run below:** that run used a
different harness, so it is recorded as its own row and is not ranked against this one.

Source: the owner's submitted result JSON, `a15-measure-runs.filled-b78a088a.json`, 7 December 2026.

### Android: real-device page (apps/web/public/real-device, tools/real-device/app.js)

**What this row is not.** It is not the shipping page, not a production origin, and not a named head. It is not /studio/measure. It does not prove how /studio/measure or the site performs.

**Head SHA: none can be named.** The numbers came from a Drive-hosted HTML file (below), not from a checkout, so no commit produced them. The JSON carries no commit field. Whether that file's bundle matches apps/web/public/real-device/app.js on main is not verified.

| Field               | Value                                                                      |
| ------------------- | -------------------------------------------------------------------------- |
| Device              | SM-A155F, Android 16.0.0, 8 GB RAM, 8 cores, 384x832, DPR 2.8125           |
| Browser             | Google Chrome 158.0.8127.92                                                |
| GPU                 | ANGLE (ARM, Mali-G57 MC2, OpenGL ES 3.2). Page classification: REAL DEVICE |
| Network as reported | 3g, downlink 1.5 Mbps, rtt 300 ms                                          |
| Battery             | 24% (below the sheet's 30% tip)                                            |
| Run time            | 2026-12-04 16:08:47 UTC (16:09 EET message)                                |
| assetsEmbedded      | false (the GLB was fetched over the network)                               |
| HDRI                | 1k                                                                         |

| LOD    | median fps | p5 fps | frame p95 (ms) | load fetch+parse (ms) | triangles |
| ------ | ---------- | ------ | -------------- | --------------------- | --------- |
| High   | 60.2       | 56.2   | 17.8           | 4195 + 297            | 36178     |
| Medium | 59.9       | 55.9   | 17.9           | 2822 + 156            | 13237     |
| Low    | 59.9       | 55.2   | 18.1           | 2182 + 112            | 5450      |

Orbit: 12 s per LOD (698, 701, 701 frames).

**Load numbers, recorded as measured.** First load, coupe High: TTFV 10962 ms from navigation start, 6488 ms from the start tap. TTI 11036 ms from navigation start. GLB fetch 4633 ms (2,053,300 B), parse 268 ms. The link was reported as 3g. The page was a Drive-hosted file over a throttled link. This is not a production origin, and these figures must not be read as a production load time, better or worse.

**Switch numbers (firstFrameMs | worst frame of next 20, ms).** Coupe: 6187 | 17, then 14155 | 18. SUV: 2284 | 19 and 2401 | 18. Wheels: aero 619, spoke 720, original 20, aero 369, original 20 (worst-next-20 18 to 28). Colours: red 20, blue 19, yellow 21, green 19, silver 22, matte 19 (worst-next-20 18).

**Differences from /studio/measure (a to g, as written):**

a) 12 s per LOD by default, not 30 s. The URL parameter ?orbit=30 (max 60) would match, so the Dec 4 run does not.
b) HDRI is 1k on a phone (innerWidth under 768) versus fixed 2k on /studio/measure. That is lighter work, so fps may read slightly high.
c) Canvas is a 240 px tall box. Camera height is fixed 2.2 here, versus 2.2 plus a slow sine bob on /studio/measure.
d) Load ms here includes fetch time. The JSON says assetsEmbedded false, so the GLB was a real network fetch (4633 ms on first load, 4195 ms at High LOD), on a link the browser reported as 3g. It is a Drive-hosted page over a throttled link, not a production origin. Load ms reflects that setup only. Where the page fetched the GLB from is not recorded in the JSON and is not verified.
e) 60.2 median with p5 around 56 means the screen's 60 Hz cap, not GPU headroom. It proves "at least 60 fps median on this scene", not how far above. The sheet's 30 fps rule is met by a wide margin.
f) Battery was 24%, under the sheet's "above 30%" tip. Note it in the table.
g) Whether the Drive file is the same build as main's bundle is not verified.

**Source preserved.** Drive file `real-device-3d-measure.html`, 7,893,256 bytes, modified Friday 2026-12-04 15:59:14 EET, not shared. https://drive.google.com/file/d/1hpoEN5Or4pY69yZ8j8Ey5PMlVNp35OaP/view
sha256 of the HTML: e38df84462633eb762fa48e9271564e458a8cb9695f7da47801a021b35ecf629 — identifies the saved artifact; is not a source commit; is not proof that the HTML served during the phone run matched it.
Result text: owner's WhatsApp message, 2026-12-04 16:09:09 EET, full JSON included.

## What the numbers will decide

- The adaptive LOD thresholds in `apps/web/src/lib/lod-policy.ts` are PROPOSED,
  not measured. Real runs tune them.
- Target on the sheet owner's call: commonly cited floor is a stable 30 fps
  median on the weakest supported phone at the default LOD.
