# Real-device 3D measurement page

Source: `app.js`, `index.html`. Bundle: `apps/web/public/real-device/app.js` (built with esbuild, three 0.170.0, minified).
Served at `<site>/real-device/index.html`. Runs the scenarios on the phone, sends nothing.
Labels: the page prints "REAL DEVICE" only when the browser is an Android phone browser AND the GPU renderer string is not a software renderer (SwiftShader, llvmpipe, software). Otherwise it prints "NOT A REAL-DEVICE RESULT". This is what the browser reports about itself; it is not proof.
Test URL params (for CI/dev only): `?orbit=SECONDS` (default 12), `?frames=N` frames sampled after each switch (default 20).
Not measurable from a web page: GPU memory (NOT MEASURED). JS heap comes from `performance.memory` (Chrome only, coarse).
TTI here = first time after the first frame that 5 frames in a row took 50 ms or less. Not the same definition as the EMULATED numbers.
Rebuild: esbuild bundle of `tools/real-device/app.js` with `three` resolved from `apps/web/node_modules`.
