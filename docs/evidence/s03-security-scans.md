# Stage 03 security scans (J7)

> **خلاصة عربية:** فحص أسرار gitleaks على كل تاريخ الفروع وتدقيق تبعيات pnpm في المرحلة 03، بملخصات لا تحمل أي قيمة سرية.

Run on 2026-12-04 on `feat/s03-j7-assurance`. Summaries only; no secret value and no
full advisory text is reproduced here.

## Secret scan — gitleaks 8.28.0, full history

```
$ gitleaks detect --source . --no-banner --report-format json --report-path /tmp/gitleaks-report.json
63 commits scanned.
scanned ~12688000 bytes (12.69 MB) in 2.84s
no leaks found
```

The report file contained 0 findings. The scan covers every commit on every branch in
the clone, including the Stage 02 history.

## Dependency audit — pnpm audit

```
$ pnpm audit --json | jq .metadata.vulnerabilities
{ "info": 0, "low": 1, "moderate": 27, "high": 9, "critical": 0 }
```

Nine high findings (8 advisories; one fires twice), every one in a build or dev tool
chain, none imported by application code:

| Advisory | Chain |
| -------- | ----- |
| glob CLI command injection | `packages/db > node-pg-migrate > glob` (migration CLI) |
| postcss arbitrary file read | `apps/web > next > postcss` (build time) |
| postcss path traversal | `apps/web > next > postcss` (build time) |
| extract-zip symlink traversal (2 advisories) | `apps/web > lighthouse > puppeteer-core > @puppeteer/browsers > extract-zip` (dev tool) |
| basic-ftp quadratic DoS | `... > proxy-agent > get-uri > basic-ftp` (dev tool) |
| vite launch-editor bypass (Windows) | `packages/ui > vite` (Storybook) |
| zod memory exhaustion | `... > chromium-bidi > zod` (dev tool) |

Patched versions exist for every advisory except `extract-zip` (no patched release
yet). Recommended follow-up: upgrade or pin `glob`, `postcss`, `basic-ftp`, `zod`,
`vite`; track `extract-zip` upstream. Not done in J7 to avoid a last-minute tool-chain
upgrade across the stack.
