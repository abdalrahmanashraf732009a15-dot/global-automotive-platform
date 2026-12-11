# studio-launch-gate.spec.ts: what it asserts, and what main can satisfy

> **خلاصة عربية:** ماذا يؤكد ملف studio-launch-gate.spec، وأي تأكيد منه يستطيع main أن يحققه، مقيسًا على بناءين محليين.

T3.1 audit. The spec lives at `apps/web/e2e/studio-launch-gate.spec.ts`; it exists on
`origin/e2e-spec-fix` at `b6ade1d` and on `origin/feat/s04-studio-compare-fitment` at `d63a2ec`. It
comes from the A line and is not on `main`.

Two tests and seven assertions come from A. An eighth (C1) was added on 2026-12-06 while porting the
spec, and is marked as added below so nobody reads it as A's. Each was evaluated by running the same
checks in headless Chromium
at 1440x900 against two locally served production builds: `main` at
`996f78a5c67253662ff5bd51d0c94075475ca195` on port 3001, and PR #61's head
`777a1921ca709c9ebfa08ba858075962e30c8a14` on port 3000. Measured 2026-12-06 00:46-00:48 EET.

| #   | Assertion                                                                | main 996f78a5      | #61 head 777a192                 | Verdict after #61 |
| --- | ------------------------------------------------------------------------ | ------------------ | -------------------------------- | ----------------- |
| A1  | `/en/studio`: the first `section` button (the launch control) is visible | 0 buttons          | 1, visible                       | satisfiable       |
| A2  | `/en/studio`: the first `section img` (the poster) is visible            | 0 images           | 1, visible                       | satisfiable       |
| A3  | `/en/studio`: after 1500 ms there is no `canvas`                         | 1 canvas           | 0 canvases                       | satisfiable       |
| A4  | `/en/studio`: `typeof window.__studio === 'undefined'`                   | `object`           | `undefined`                      | satisfiable       |
| B1  | `/en/studio/measure`: the `h1` is visible                                | visible            | visible ("Measure performance…") | satisfiable       |
| B2  | `/en/studio/measure`: no `[data-testid^="studio-launch"]` element        | 0                  | 0                                | satisfiable       |
| B3  | `/en/studio/measure`: a link named "Studio" is visible                   | 2 matches, visible | 2 matches, visible               | satisfiable       |
| C1* | `/en/studio/measure`: no `canvas` before its own start control is used   | 1 canvas           | 0 canvases                       | satisfiable       |

`*` C1 is added, not A's. See the paragraph below.

So the gate is satisfiable on `main` **after #61**, and on `main` as it stands today four of the
seven assertions fail: the studio on main mounts the viewer without a launch control (`canvas` = 1,
`window.__studio` = an object, no launch button, no poster image). That is the reason the gate was
written, and the reason T3.2 is sequenced after #61 rather than before it.

**One thing A's spec did not assert, now asserted (C1).** On main the measure page mounts a `canvas`
without a click; on the #61 head it does not (it waits for its own start button). A's two measure-page
assertions pass on both builds, because they only check that the studio's launch control is absent and
that the Studio link is present, so the measure page's own gate could change underneath them and the
spec would stay green. C1 closes that: it asserts the canvas is not mounted before the measure page's
start control is used. It fails on main (1 canvas) and passes on the #61 head (0 canvases). It is
added to the spec in the same commit as this note, and the comment in the spec says it is an addition.

**Which of the eight would have caught it.** None of A's seven. If the measure page went back to
mounting its canvas immediately, B1 still passes (the `h1` is visible), B2 still passes (no
`studio-launch` test id exists either way) and B3 still passes (the Studio link is unaffected), and
A1-A4 only ever look at `/en/studio`. C1 is the only assertion of the eight that fails when the
measure page mounts early, which is why it exists.

**Not verified here.** The spec was not executed through the Playwright runner in this audit; the
seven checks were run directly against the two served builds. A green run of the spec itself is
T3.2's proof, on the branch that adds it.
