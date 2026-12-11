# VISION Stabilization Program — Final Report

Program: VISION Order 004 (13 phases)
Generated: 2026-12-11T23:20:00+02:00
Branch: feat/vision-phase-a
Base SHA: e56933929f421efb0223c3a059d59837190a3f3e
Status: 13 original program PRs + 6 post-delivery PRs open. 0 merges. 0 deploys. 0 tags. No secret. Waiting on 8 Owner decisions + 5 Supervisor decisions.

---

## 1. Executive summary

13 phases were assigned and 13 PRs are open against `feat/vision-phase-a` (#139–#151) at the time this report was generated.
No merge to `main`. No deploy. No tag. No secret committed.
All red CI jobs are documented; 2 fixed in-scope (#147, #148); 3 require a decision.

---

## 2. PRs delivered

| #   | Phase                 | Branch                    | PR   | State | Key artifact                                                                      |
| --- | --------------------- | ------------------------- | ---- | ----- | --------------------------------------------------------------------------------- |
| 1   | State audit           | `chore/audit-state`       | #144 | open  | `docs/reports/state-audit.md`                                                     |
| 2   | Triage                | `chore/triage`            | #139 | open  | `docs/reports/open-prs.md`, `stale-branches.md`, `branch-diff-main-vs-phase-a.md` |
| 3   | Data gap              | `chore/data-gap`          | #140 | open  | `docs/reports/data-gap-133-120.md`                                                |
| 4   | display_status        | `feat/display-status`     | #143 | open  | `migration 0009`, `image-display.ts`                                              |
| 5   | DOM + AVIF prep       | `feat/dom-verification`   | #148 | open  | `dom-verification.md`, `avif-pipeline-plan.json`                                  |
| 6   | i18n + RTL + a11y     | `chore/i18n-a11y`         | #147 | open  | `i18n-a11y-audit.md`                                                              |
| 7   | Security              | `chore/security`          | #141 | open  | `security-audit.md`, `.env.example`                                               |
| 8   | Migrations verify     | `chore/migrations-verify` | #142 | open  | `migrations-verification.md`                                                      |
| 9   | Lighthouse baseline   | `chore/lighthouse`        | #146 | open  | `lighthouse-baseline.md`                                                          |
| 10  | CI hardening          | `ci/workflows`            | #145 | open  | `.github/workflows/{verify,lighthouse,evidence}.yml`                              |
| 11  | Deploy preview prep   | `deploy/preview-config`   | #149 | open  | `vercel.json`, `netlify.toml`, `deploy-prep.md`                                   |
| 12  | Docs + Runbook        | `docs/program-report`     | #150 | open  | `README.md`, `runbook.md`, `architecture.md`, `decisions.md`, `onboarding.md`     |
| 13  | Final report + bundle | `docs/final-report`       | #151 | open  | this file + bundle                                                                |

> All 13 PR numbers were read from `gh pr list` (`--base feat/vision-phase-a`, 2026-12-11 23:07 +02:00): #139–#151, all open, none merged.

---

## 3. Key findings (from phases 1–12)

### 3.1 Broken product endpoint (fixed in #148)

- `GET /vehicles/:id` returned 500 for every vehicle on `phase-a`.
- Root cause: missing `LEFT JOIN LATERAL` on `img.storage_key`, existing since `e569339`.
- Fix in #148. Merged? No. Open.

### 3.2 Migration numbering conflict (needs decision)

- 3 branches (`feat/catalog-reference-design`, `fix/phase1-ops-evidence`, `feat/password-reset`) carry `0006/0007/0008` under different names, up to `0020`.
- Merging any of them with `phase-a` will cause a real numeric collision.
- Evidence: #142.
- Proposed resolution in `docs/reports/migrations-conflict.md`. Not executed.

### 3.3 Red CI jobs on phase-a (before any of our PRs)

- Original: 4 red. Corrected by Rook to 5 (adds Admin e2e / Playwright, 9 failing cases: studio + RTL).
- Fixed in-scope: API tests (#148), axe (#147).
- Remaining red (need decision): DB constraints (linked to migration 0003), bundle budget (/[locale] = 122 kB vs limit 114 kB), Admin e2e / Playwright (studio + RTL).
- Evidence: #145, #142, #147, #148.

### 3.4 Image policy

- 24 generated images. All display_status = 'not_displayed' by default (#143).
- displayed requires a reason mentioning AI/generated.
- DB audit table vehicle_images_display_audit records every change.
- DOM verification (#148): 0 generated <img> on /ar/cars, /en/cars, /ar/cars?market=eg, /ar/cars?market=sa.
- Evidence: #143, #148.

### 3.5 Data gap 133/120

- Raw branch: 133 files = 125 unique models.
- Frozen: 152 rows = 139 models, 111 eligible, 124 with year.
- data/published.json absent → frozen used as fallback.
- Shared models: 36. Models in raw but not published: 89.
- The number "120" doesn't match any measured count. Unverified.
- Evidence: #140.

### 3.6 Audit (from phase 1)

- main @ 5499487; phase-a @ e569339; ahead 126, behind 0; 207 files diff; 3 migrations; 154 remote branches.
- Folder public/cars has 54 files (not 23 — the 23 was the count of unique files for the 24 generated records; Comfort & Luxury share one file).
- Evidence: #144.
- Re-measured on 2026-12-11 23:06 +02:00: 126 ahead / 0 behind, 207 files, migrations `0006/0007/0008` in the diff, `apps/web/public/cars` = 54 files, 166 remote branches (the audit's 154 was the count at phase 1; the 12 phase branches opened since are the difference).

### 3.7 Security

- 0 secrets in tree and in 1078 commits.
- 14 acceptable findings (local DB passwords + test fixtures).
- 2 high + 6 moderate in prod deps. high = postcss transitively via next.
- Evidence: #141.

### 3.8 Accessibility + i18n

- 1 serious link-name on 4 card elements → fixed (#147).
- Post-fix: 0 violations on 28 routes.
- global-error.tsx still hardcodes lang=ar dir=rtl for English visitor. Not fixed in this program.
- /cars?market=eg (lowercase) returns empty page (filter compares EG / SA). Not fixed in this program.
- Evidence: #147, #148.

### 3.9 Performance (Lighthouse, mobile, 3 runs)

- /ar: performance 0.40–0.46, accessibility 0.97, best-practices 0.97, seo 0.92.
- /en: performance 0.67–0.72, accessibility 0.97, best-practices 1.00, seo 0.92.
- Target 0.8: not met in any reading.
- 1 vCPU device, TBT variance high → readings are baseline, not verdict.
- Evidence: #146.

### 3.10 AVIF / WebP (prep only, no conversion)

- 54 files, 12.6 MB total.
- Estimated AVIF: ~4.0 MB (−68%), WebP: ~7.0 MB (−45%).
- No file converted. Estimates only.
- Evidence: #148.

---

## 4. What was NOT done (and why)

| Item                                 | Reason                                                                                                                                        |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Merge to main                        | Requires Owner written approval + branch protection + migration conflict resolution                                                           |
| Deploy                               | Requires Owner approval + branch protection + preview review                                                                                  |
| Convert images to AVIF/WebP          | Plan only (Phase 5); execution needs Owner approval                                                                                           |
| Set display_status = 'displayed'     | Owner decision pending (8 decisions)                                                                                                          |
| Fix migration numbering              | Decision pending (Supervisor)                                                                                                                 |
| Fix postcss high                     | Plan in progress (fix/postcss-override PR)                                                                                                    |
| Fix global-error.tsx locale          | Separate PR (fix/global-error-locale)                                                                                                         |
| Fix /cars?market=eg case             | Separate PR (fix/market-case)                                                                                                                 |
| Delete stale branches                | Proposal only (46 branches); no deletion without approval                                                                                     |
| Close old draft PRs (#62, #44, #46)  | Proposal only; no closure without approval                                                                                                    |
| Upload the bundle as a release asset | The order's step 10 uses `gh release create`, which creates a tag; tags are forbidden by the Owner's rule. Left for the Supervisor to decide. |

---

## 5. Open decisions

### 5.1 Owner decisions (8 — designs/images only)

1. Image path: A stock primary / B generated all with AI badge / C mix (recommended)
2. Arabic badge text: literal English / Arabic fasih translation
3. Display 24 or 20 (exclude C180 + Sunny)
4. C180 + Sunny: regenerate or exclude
5. Market scope: Egypt only / Egypt + Gulf with visible filter
6. Workshops/dealerships: 158 + 339 rows — publish as "unverified" / hold / verify by phone first
7. Logo in site: replace YOUR CAR text now / defer
8. Facebook page: personal account / agent prepares + Owner presses final / defer

### 5.2 Supervisor decisions (5)

1. branch protection on main + phase-a with required check (not yet enabled).
2. Migration numbering resolution (see §3.2).
3. Constraint tests 0003 (3 missing tests; linked to migration 0008 removal).
4. postcss override: pnpm.overrides vs next upgrade.
5. Bundle budget: 122 kB vs limit 114 kB — raise limit or split bundle.

### 5.3 Corrections from Rook (accepted)

- Red CI jobs: 4 → 5 (Admin e2e / Playwright adds 9 failing cases).
- public/cars file count: 23 → 54 (23 was unique files for the 24 generated records).

---

## 6. Program constraints — verified

- [x] No git push origin main
- [x] No gh pr merge
- [x] No git push --force
- [x] No branch deleted
- [x] No image deleted
- [x] No license record deleted
- [x] No data row deleted
- [x] No modification to apps/web/public/cars/*.jpg
- [x] No modification to cars-pass-images
- [x] No modification to data/vehicles/_/_.json
- [x] No modification to apps/web/src/data/cars-pass.json
- [x] No modification to tokens.css
- [x] No display_status = 'displayed' executed
- [x] No image converted to AVIF/WebP
- [x] No deploy
- [x] No paid service
- [x] No secret in code or PR
- [x] No two phases in one PR
- [x] ADR-S06 untouched
- [x] ADR-0001 draft only, pending Owner
- [x] No decision on any of the 8 Owner items

---

## 7. Next steps (ordered)

1. Supervisor reviews this bundle + PRs #139–#148 + 5 extra PRs.
2. Supervisor decides 5 items in §5.2.
3. Owner decides 8 items in §5.1.
4. Supervisor + Owner enable branch protection on main and phase-a.
5. Supervisor opens PRs for: fix/global-error-locale, fix/market-case, chore/migrations-conflict-report, fix/postcss-override, chore/perf-deep-dive.
6. Supervisor closes stale branches (46 proposed) and old drafts (#62, #44, #46) after written approval.
7. Owner gives written merge approval for feat/vision-phase-a → main.
8. Supervisor runs full CI on merged tree. Merges only if all green (or documented exceptions).
9. Owner approves deploy. Deploy preview first, then production.

---

## 8. Program footprint

| Metric | 13 original program PRs (#139–#151) | 6 post-delivery PRs (#157–#162) | Combined (per-PR sums) |
| --- | ---: | ---: | ---: |
| PRs opened | 13 | 6 | 19 |
| Commits | 54 | 7 | 61 |
| Changed files | 214 | 90 | 304 |
| Lines added | 65,015 | 880 | 65,895 |
| Lines removed | 8,203 | 29 | 8,232 |
| PRs merged | 0 | 0 | 0 |
| Deploys | 0 | 0 | 0 |
| Tags | 0 | 0 | 0 |

> Counts are measured from the live GitHub PR and commit data on 2026-12-12: PR counts, changedFiles, additions, deletions, and commits listed per PR. Changed-file and line totals are sums across PRs, so a path present in more than one PR is counted more than once. The 13-PR figures are the state before this report revision was committed; the 6 follow-up PRs are #157–#162. PR1 (chore/format) was not created and is excluded.

---

## 9. Evidence bundle

- File: `evidence-<ts>.tar.gz` (not committed to git)
- SHA256: in `docs/reports/bundle-sha256.txt`. The bundle contains a copy of this report, so the hash cannot be written inside the file it hashes; the committed hash file is the authority.
- Contents: see `docs/reports/evidence-bundle.md`
- The `evidence-20261211-2315.tar.gz` bundle and its SHA256 `235fd9160764a395cc5f5089dbca0c4943e29994cd28c7cb209ac65c44363d99` predate the six post-delivery PRs and remain unchanged. Any later verification must account for that timing.

---

## 10. Sign-off

Prepared by: Rook (project agent)
Reviewed by: Supervisor (pending)
Owner signature: pending (8 decisions + merge approval + deploy approval)

Reminder: This report does NOT authorize merge or deploy. It is evidence of work done.


## 11. Post-delivery PRs (Order 004 follow-up)

| # | الغرض | الفرع | PR | Commit | Base |
|---|---|---|---|---|---|
| 1 | تنسيق 13 ملف | chore/format | — | — | لم يُنشأ |
| 2 | bundle budget baseline | chore/bundle-budget | #158 | e4c0fc8c77297c53939fc84b373e64b18daa6c3d | feat/vision-phase-a |
| 3 | market fallback | feat/market-fallback | #161 | 8689aea6755351806702705fda6fb7fbe5aac60f | feat/vision-phase-a |
| 4 | ترقيم الترحيلات | chore/migrations-renumber | #162 | e096a20ffa29f20633423c1866ea8ab137f0b3db | feat/vision-phase-a |
| 5 | تسجيل اختبار global-error | test/global-error-unit | #159 | b5e9f8d91d9956008bd571f62b0f650d8084c31b | fix/global-error-locale (مرتكز على #156) |
| 6 | خلاصة عربية في الوثائق | chore/docs-arabic-summary | #157 | 3e7b98ab3359be16e90d589e9b7256c2e60e2b38 | docs/program-report (مرتكز على #150) |
| 7 | حالة الـADR | chore/adr-status | #160 | 9d23a4bc4035c12c2c633780fcb0f5c35d44c58d | feat/vision-phase-a |

- PR 1 (chore/format) لم يُنشأ: format:check أخضر أصلًا على feat/vision-phase-a وعلى docs/program-report بالـprettier المثبّت في الريبو (3.10.2). الادعاء بوجود 13 ملفًا غير منسّق جاء من تشغيل prettier 3.4.2. الفشل الوحيد في pnpm verify على phase-a هو خطوة test لاحتياجها Postgres محليًا.
- PR 2: الملف الحقيقي apps/web/bundle-budget.json والسكربت apps/web/scripts/check-bundle-budget.mjs (لا وجود لـ.bundle-budget.json). الخروق نزلت من 14 إلى 1؛ الرئيسية /[locale] تبقى حمراء كدين معلن (122 kB على سقف 114). لم يُرفع أي سقف ولم يُعطَّل أي فحص.
- PR 3: الفرع يستوعب #152 بالكامل (مبني على a39c23a)، فدمج #161 يغلق #152. البانر «عرض كل الأسواق» يظهر فقط عند فلتر غير صالح. 22 اختبارًا في car-filter.test.mjs، وtest:unit 75/75.
- PR 4: أسماء الملفات بقت 2026121101_ / 2026121102_ / 2026121103_ (وليس بادئة واحدة، للحفاظ على ترتيب 0006←0007←0008). المحتوى بايت ببايت كما هو (rename 100%). test:db أحمر 84/84 (expected 87) على phase-a قبل التسمية وبعدها بنفس النتيجة، بسبب أن 0008 يشيل triggers الـ0003. إعادة تشغيل ترحيل على قاعدة قديمة تفشل بصخب عند 0006 (column price_amount already exists).
- PR 5: base هو fix/global-error-locale لأن الاختبار يعتمد على مكوّن #156؛ يجب تحويل الـbase إلى feat/vision-phase-a بعد دمج #156. test:unit من 57 إلى 62.
- PR 6: base هو docs/program-report لأن ملفات الوثائق الأربعة ليست على phase-a؛ يندمج بعد #150. 69 ملفًا أخذوا سطر خلاصة عربية، و18 ملفًا في docs/reports تُركت كما هي، ولم يتغير أي حرف إنجليزي.
- PR 7: ADR-0001 صار DRAFT صريحًا ومعلّقًا على قرارات الصور الثمانية، وفهرس decisions.md محدّث. ADR-S06 لم يتغيّر: يبقى ACCEPTED على فرعه feat/vision-catalogue-preview بانتظار قرار المالك بين ACCEPTED وSUPERSEDED (partial).
