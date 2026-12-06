Failure evidence for e2e/studio-fallback.spec.ts, as Playwright wrote it.

Head:            fb33049 (PR #56, evidence/lighthouse-38233df)
CI run:          47528702678 (run#217), job "Admin console e2e (Playwright) with axe and screenshots"
Artifact:        playwright-test-results, artifact id 15936776446
Files:           test-failed-1.png, error-context.md (webview snapshot at the 30s timeout)

What the failure was: the test asserted getByTestId('studio-webgl-fallback'), which lives in
StudioViewer.tsx. With WebGL disabled the studio renders StudioLaunch instead, and StudioLaunch
deliberately does not offer the launch control, so StudioViewer never mounts. The page snapshot in
error-context.md shows the poster still, the localized "3D preview is not available" status and no
canvas: the fallback was rendering, under a different testid.

Fixed in 6f6cce4 (test asserts studio-launch-webgl-fallback); green in run 47529838869 (run#225).
