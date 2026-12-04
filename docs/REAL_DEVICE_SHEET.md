# Real-device 3D measurement sheet (Stage 03)

Emulated numbers cannot prove real GPU performance (the Stage 02 spike got 1
to 54 fps in software rendering). This sheet is how the owner collects the real
numbers on three devices: an Android phone, an iPhone (Safari) and a laptop.

**Real-device fps stays UNVERIFIED until this sheet is filled in and sent back.**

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

The JSON also carries the GPU string, user agent, device pixel ratio, screen
size and a battery hint, so one paste per device is enough.

## What the numbers will decide

- The adaptive LOD thresholds in `apps/web/src/lib/lod-policy.ts` are PROPOSED,
  not measured. Real runs tune them.
- Target on the sheet owner's call: commonly cited floor is a stable 30 fps
  median on the weakest supported phone at the default LOD.
