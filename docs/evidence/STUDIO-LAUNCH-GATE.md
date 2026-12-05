# studio-launch-gate.spec.ts: what it asserts, and what main can satisfy

T3.1 audit. The spec lives at `apps/web/e2e/studio-launch-gate.spec.ts`; it exists on
`origin/e2e-spec-fix` at `b6ade1d` and on `origin/feat/s04-studio-compare-fitment` at `d63a2ec`. It
comes from the A line and is not on `main`.

Two tests, seven assertions. Each was evaluated by running the same seven checks in headless Chromium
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

So the gate is satisfiable on `main` **after #61**, and on `main` as it stands today four of the
seven assertions fail: the studio on main mounts the viewer without a launch control (`canvas` = 1,
`window.__studio` = an object, no launch button, no poster image). That is the reason the gate was
written, and the reason T3.2 is sequenced after #61 rather than before it.

**One thing the spec does not assert, recorded so nobody reads it as covered.** On main the measure
page mounts a `canvas` without a click; on the #61 head it does not (it waits for its own start
button). The spec only checks that the measure page carries no studio launch control and still shows
the Studio link, so both builds satisfy it. If the measure page's own gate matters, that needs its
own assertion; this spec is not it.

**Not verified here.** The spec was not executed through the Playwright runner in this audit; the
seven checks were run directly against the two served builds. A green run of the spec itself is
T3.2's proof, on the branch that adds it.
