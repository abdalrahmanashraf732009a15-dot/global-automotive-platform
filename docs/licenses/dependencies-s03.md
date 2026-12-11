# New dependencies added in Stage 03

> **خلاصة عربية:** كل حزمة أُضيفت في المرحلة 03، بإصدارها وترخيصها من داخل الحزمة نفسها والغرض منها.

| Package                      | Version | Added in | Licence (from the package itself)                                                                               | Purpose                                                                                     |
| ---------------------------- | ------- | -------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| @fontsource/barlow-condensed | 5.3.0   | J1       | package MIT; bundled font OFL-1.1 (LICENSE inside the package, copied to docs/licenses/BarlowCondensed-OFL.txt) | Self-host Barlow Condensed (named in packages/ui tokens) weights 600+700, latin subset      |
| ioredis                      | 6.1.1   | J2       | MIT (LICENSE inside the package)                                                                                | Redis client for the shared rate limit store                                                |
| kysely-codegen               | 0.20.0  | J3       | MIT (package.json "license" field)                                                                              | Generate TypeScript row types from the live schema (PROPOSED, docs/adr/ADR-S03-db-types.md) |
| sharp                        | 0.35.6  | J4       | Apache-2.0 (LICENSE inside the package)                                                                         | Server-side image decode, EXIF strip, WebP re-encode, responsive sizes                      |
| piexifjs                     | 1.0.6   | J4 (dev) | MIT (package.json "license" field)                                                                              | Test fixture only: build a JPEG carrying EXIF GPS to prove metadata is stripped             |
| @types/piexifjs              | 1.0.0   | J4 (dev) | MIT (package.json "license" field)                                                                              | Type declarations for the piexifjs test fixture                                             |
| @playwright/test             | 1.65.2  | J5 (dev) | Apache-2.0 (package.json "license" field)                                                                       | Browser e2e for the admin console; chromium downloaded by `playwright install`              |
| ajv                          | 8.20.0  | J7 (dev) | MIT (package.json "license" field)                                                                              | Validate API responses against the committed OpenAPI schemas in the contract tests          |

Checked with `pnpm licenses list` on 2026-12-03; nothing with a non-OSS or unclear licence was added. No paid service, no account, no key.
