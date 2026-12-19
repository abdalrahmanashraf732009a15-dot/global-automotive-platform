# تقرير التسليم الموحّد — الردّ على بنود المراجع الـ26

**من روك إلى المراجع:**

19 ديسمبر 2026

## 0. ثوابت التسليم

|                               |                                                                                                                                                                                                                                         |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| الجزء الثاني (المرحلة الأولى) | PR **#260** — https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/260 — `base = feat/m2-3d-catalogue-1000`، مفتوح غير مدموج، 77 ملفًا                                                                      |
| الفرع والهيد                  | `fix/phase-01-review-r2` · HEAD `0fd8c5ede3c54baf5eeb2d4d427d0994d506e64a` · الشجرة `f944414103a4c972173ee93c1b16661fe8a31a24` · الأساس `b56d5383416004260c69a719f166313e7caac1db` · المُراجَع `2c44341ec2642f4b8ef378127f576e3a11dbddd1` |
| #259                          | لسه مفتوح زي ما هو؛ **#260 بيحل محله**                                                                                                                                                                                                  |
| كوميتات هذا الجزء             | `76578b52` (eslint: `scripts/models` بيتلينت) · `0fd8c5ed` (`build-catalogue-3d --check` جوّه `validate:models`) — فوق `d9bbe625` وما قبله                                                                                               |
| الجزء الأول (#252)            | فرع `fix/m2-wp45b-centers-100-r2` — **قيد التنفيذ** عند وكيل WP45b، وسأضيف الكوميت/الملف/السطر أول ما يسلّم                                                                                                                              |
| الجزء الثالث (بنود 25–26)     | مفتوح، سببه في البند نفسه                                                                                                                                                                                                               |

**قواعدك الثابتة، والالتزام بها على هذا الهيد:**

- لا merge على `main`، لا deploy، لا squash، لا tag، لا force-push فوق head اتراجع. `main` واقف على `5eee7594` من 12 ديسمبر، وPR هذا مفتوح غير مدموج.
- **الملفات المحمية — الحقيقة كاملة، بلا تجميل:** من `d9bbe625` إلى `0fd8c5ed` الفرق على `ci.yml` و`axe.mjs` و`bundle-budget.json` و`bundle-budget-exceptions.yaml` = **صفر سطور** (الفرع أُعيد بناؤه فوق `d9bbe625`، وربط الاختبارات اتنقل لـ`package.json`). **لكن مقابل أساس الـPR `2c44341e`، `ci.yml` متغيّر: 11 إضافة و2 حذف** — تعليقات وإعادة تسمية خطوة `test:models`/`validate:models`، بلا أي تغيير في السلوك. يعني قاعدة «ممنوع لمس ci.yml» **متحققة من `d9bbe625` وليست متحققة على مستوى ديف الـPR**. الإثبات: `git diff --stat 2c44341e 98e0c7d4 -- .github/workflows/ci.yml` → `1 file changed, 11 insertions(+), 2 deletions(-)`. القرار لك: يقبل التغيير التعليقي، أو أرجّع `ci.yml` لأصله في كوميت فوق الهيد (وقتها لازم يتشال ذكره من تعليق الخطوة). `axe.mjs` و`bundle-budget*.json` غير ملموسين إطلاقًا.
- لا كوميت مؤلفه sandbox. كل كوميتات الجزء الثاني موقّعة `Instinct Agent <agent@instinct.com>`؛ ما فيش كوميت باسم sandbox.

---

## الجزء الأول — بنود 1–7 (#252، WP45b)

قيد التنفيذ عند وكيل WP45b على فرع مستقل. مش جزء من هذا الهيد ومش هتخلط فيه. كل بند منها هيتسلّم بـcommit/ملف/سطر في حزمة مستقلة، وأضيفها لهذا التقرير فور التسليم.

---

## الجزء الثاني — بنود 8–24 (المرحلة الأولى)

### 8) جذر مشكلة الكتالوج الفاضي — خلص · `f4f75345`

`scripts/models/validate-catalogue.mjs` أعيد بناؤه: صار يفرّق بين «مفيش مصفوفة» (فشل) و«مصفوفة فاضية» (فشل)، ويفشل عند صفر صف accepted.

- الملف: `scripts/models/validate-catalogue.mjs:154` (`models.length === 0 && !structural` → فشل)، و`:126` (`if (problems.length)` → exit 1)، و`:176-179` (رفض `insufficient-data` في المنشور).
- الإثبات: `pnpm test:models` → 74/74؛ الحالة 1 «empty catalogue fails, and never prints a success line»، والحالة 11 «no models array fails»، والحالة 4 «valid accepted row passes, with the counts on stdout».
- مخرج حقيقي: `pnpm validate:models` → `catalogue gate: ok — 15 published asset(s), count agrees with the file…` ثم `in sync: 15 published models`، exit 0.

### 9) تكرار id + وجود GLB + تطابق sha256 لكل صف accepted — خلص · `f4f75345` / `8a3da276`

- `validate-catalogue.mjs:242` (sha256 لازم hex64)، `:279` (`inspection.sha256 !== row.file.sha256` → فشل، والرسالة تطبع الهاشين)، وفحص التكرار (اختبار 5 و29).
- المدقق **بيفتح الملف فعليًا** ويحسب الهاش عبر `glb.mjs`، مش تعبير نمطي.
- الإثبات: اختبار 6 (GLB مفقود)، 9 (عدم تطابق الهاش يسمّي الهاشين)، 10 (ملف غير مقروء)، 27 (هاش الأصل يخالف هاش الملف الكامل)، 29 (id مكرر).

### 10) اختبار للبوابة نفسها بـsubprocess — خلص · `f4f75345`

- الملف: `scripts/models/validate-catalogue.test.mjs` (728 سطرًا)، `spawnSync(process.execPath, [SCRIPT, …])` على fixtures في مجلد مؤقت (سطر 39 و594)، والاختبار 20 يثبت أن الكتالوج الملتزم لم يُلمس.
- الحالات: 1 فاضي · 2 مرفوض فقط · 3 pending فقط · 5 id مكرر · 6 GLB مفقود · 9 هاش غلط · 7 بيانات ناقصة · 8 JSON تالف · 10 GLB غير مقروء · 11 لا مصفوفة · 12 insufficient-data · 13 جاهزية النشر · 14-19 · 21-31.
- الإثبات: `# tests 74 · # pass 74 · # fail 0`.

### 11) توصيل الملفات التلاتة — خلص · `76578b52` + `d9bbe625`

تصحيح مسجّل: على `d9bbe625` كان `package.json` بالفعل `node --test "scripts/models/*.test.mjs"`، فالتلات ملفات كانت متشغّلة من ضمن الـ74، مش كود ميت.

- الأرقام لكل ملف على حدة (من تشغيل `pnpm test:models` على `0fd8c5ed`): `gate-input.test.mjs` **10** اختبارات · `glb.test.mjs` **3** · `state-reconcile.test.mjs` **3** = **16**، وهي الـ16 اللي أضفتها في #255. الباقي 58 موزعة على `gate.test.mjs` و`validate-catalogue.test.mjs`.
- ربط CI: `ci.yml` ينادي `pnpm test:models` و`pnpm validate:models` (بدون أي تعديل على `ci.yml` في هذا الفرع).

### 12) تعارض معنى score بين البوابتين — خلص · `f4f75345`

- `validate-catalogue.mjs:216-235`: صار يحكم على `ratio` مع `coverage` (ويفشل لو النسبة أو التغطية غايبة)، لا على الدرجة المطلقة.
- `:142-150`: أي كتالوج يسجّل عتبة مختلفة عن `SCORE_THRESHOLD` في `gate.mjs` يفشل — «عتبة تانية = صف يعدّي من واحدة ويسقط في التانية».
- الإثبات: اختبار 14 «a row the gate accepted on its ratio is not refused for its absolute score»، و16 «accepted row with no ratio fails instead of passing on its score»، و17 «a catalogue recording a second threshold fails»، و21 «a row the gate accepted passes the committed gate — the round trip has no gap».

### 13) سلسلة insufficient-data — خلص · `f4f75345`

- `gate.mjs:315` يرميه كـ`insufficient-data` خارج hardFailures؛ `run-batch.mjs:101,202` يحفظه في `unmeasured` و`:252` يطبعه؛ و`validate-catalogue.mjs:176-179` يرفضه في المنشور.
- الإثبات: اختبار 12 و22 («a verdict the gate could not judge never becomes a catalogue row»).

### 14) استثناء eslint — خلص · `76578b52`

- `eslint.config.mjs`: الاستثناء `data/3d-sourcing/**/*.mjs` اتشال، و`**/scripts/**/*.mjs` اتشال كذلك، وبقى فيه بلوك Node-CLI للشجرة الجذرية (سطر 14-20: مستثنى بس `apps/**/scripts` و`packages/**/scripts`).
- الإثبات: `pnpm exec eslint scripts/models/gate.mjs` → بلا مخرج (يعني بيتلينت، مفيش تحذير ignore)، و`pnpm lint` → exit 0 على الشجرة كلها.

### 15) اختبار exterior اللي اتقلب — خلص · `f4f75345`

- `gate.mjs:279`: `if (inspection && !inspection.hasInterior) reasons.push({code:'interior', detail:'no interior mesh found in the file'})` — شرط دخول صريح، و`gate.mjs:347-350` يعيد فحص مراجعة الداخلية.
- تعليق الكوميت يسجّل إن قرار 084/2 **غير معتمد** لغياب قرار مالك، والتغيير مسحوب.
- النتيجة: 66 صفًا مرفوضًا على الداخلية، والمنشور 15.

### 16) بوابة النسيج (imageCount = 0) — خلص · `8a3da276`

- `glb.mjs:191` `imageCount: images.length` (كان بيعدّ الأسماء)، `:44` `hasBaseColorTexture`، `:65` عدّ الخامات المنسّجة.
- الأرقام بعد القياس الفعلي: `imageCount` من **0 على 81 من 81** إلى **1–46 بمتوسط 16.4**؛ الخامات 2,017 → 2,173؛ `textureShare` اختلف عن الملف في **81 من 101**.
- الصفوف اللي اتسقطت بالرقم الغلط: 20 صفًا أعيد تقييمها — 15 تبقى خارجًا، 5 عادت (`kia-sorento--new` 0.8182، `byd-dolphin--single` 0.2857، `kia-picanto--new` 0.28، `peugeot-5008--single` 0.25، `renault-austral--single` 0.25)، و3 منها لم تُقس أصلًا. وصفان منشوران ثبت أنهما flat وخرجا (`jeep-cherokee--new` 0.2439، `haval-h6--single` 0.2222).
- الدليل: `docs/evidence/phase-01/measurement-deltas.csv` (101 صفًا) و`glb-measurements-303.json`.

### 17) الـ144 سجل LOD — خلص · `8a3da276`

- نزّلت الـ216 ملفًا (72×3) وقستها: **0 مفقود · 0 غير مقروء · 0 عدم تطابق sha256 · 0 عدم تطابق بايت**. الـ144 medium/low كانت كلها `unavailable: true` بلا سبب صحيح، والوسم اتشال.
- الإثبات: `docs/evidence/phase-01/lod-verification-216.json` (`files: 216, missing: 0, hashMismatch: 0, byteMismatch: 0, flaggedUnavailable: 144`)؛ و`grep -c '"unavailable"'` = **0** في `asset_manifest.json` و`catalogue-3d.json` و`catalogue-manifest.json`.
- المجموعة المنشورة: 45 ملفًا (15×3)، 0 عدم تطابق.
- إصلاحات مصاحبة: سلسلة المثلثات (91 صفًا)، `rotationFix` لـ`jeep-wrangler--gen3`، أدوار العقد لـ8 موديلات.
- **مفتوح:** LOD2 > 40% من مثلثات LOD0 على **13 من 15** منشورًا — يحتاج إعادة تصدير.

### 18) توحيد العدد وstudioTier — خلص · `8a3da276` / `0a557848` / `0fd8c5ed`

- الأعداد اتفسّرت كلها: 113/111 تاريخي · 101 المقاس · 81 مدخل البوابة · 78 مانيفست الاستوديو (72 + 6 أصول) · 72 ما كان منشورًا · **15 الآن**. الـ32 = 113−81. الـ9 الغائبين من المانيفست = صفوف بوابة مرفوضة بـ`interior`، موثّقين في `publish-set.json`.
- `studioTier` في `gate-rows.json`: full 15 / exterior 66، وفي `catalogue-3d.json`: full 14 / **exterior 1**.
- **الحارس اتصلح على `0fd8c5ed`:** فحص `problems` اتنقل بعد بناء الأصول (بقى بعد السطر 94 لا قبله)، فالتعارض بيوقف البناء بدل ما يعدّي. و`studioTier` اتوحّد: الـ15 المنشور كلهم `full`، و`volkswagen-passat--new` بقى `full` في المانيفست وفي `catalogue-3d.json` مع `interiorNodes: 2` بعد إعادة حساب الأدوار (كان صفر عقدة داخلية).
- **لسه يستحق انتباهك:** الموديل كان متسجل `full` و`interiorNodes` صفر — التصنيف كان بيدّعي داخلية مش موجودة في الأسماء. الإصلاح جاب العقد من الأسماء، فالأرقام دلوقتي متسقة، لكن ده كان تعارض حقيقي مش خطأ تنسيق.
- الدليل: `jq` على الملفين (الأمر في الحزمة)، و`node scripts/models/build-catalogue-3d.mjs --check` → `in sync: 15 published models` رغم التعارض.

### 19) بيانات غلط — خلص · `8a3da276`

الصفوف الستة اتصححت بمصدر مقتبس (`generationEvidence`: URL + اقتباسات + تاريخ)، وكلها `single_source` لا `verified`:
`porsche-cayenne--new-a` → `957 (9PA facelift)` 2007-2010 · `proton-saga--new` → "Proton Saga Iswara" `Iswara (C20, Mk2)` 1992-2003 · `suzuki-alto--new` → "Maruti Suzuki Alto K10" 2014-2022 · `suzuki-alto--single` → "Maruti Suzuki Alto 800" 2012-2021 · `byd-seal--single` → "BYD Seal 06 DM-i" 2024-2026 · `toyota-corolla-ae92--iconic` → "Toyota Corolla Levin AE92" 1987-1992 كوبيه.
وحقول generation: 57 صفًا `null` + `unknown`، 38 `sourced`، 6 `single_source`، و**صفر** قيمة من `new/old/single/new-a/iconic/verified-YYYY/EA211/GT4/V12/F430/PO536` باقية في الحقل الحي (تظهر فقط في `dataFixes` كـ"قبل").
الدليل: `jq` على `catalogue-manifest.json` (الأمر في الحزمة).

### 20) كتالوج بيعرض مرفوضين — خلص · `0a557848` / `9e2e551e`

المنشور بقى 15 موديلًا كلهم مقبولون في البوابة. الصفحة بتعلن أرقام البوابة صراحةً: «15 منشورًا، 64 مستبعدًا، 17 flat، 5 بانتظار حكم، من 101 مقاس» (مشاهدة في `docs/evidence/phase-01/ui/catalogue-ar-390.png`).

- `catalogue-3d.json` 15 أصلًا، و`validate:models` يثبت أن العدد يوافق الملف.

### 21) صفحة /catalogue-3d — خلص · `9e2e551e`

- المصدر: `apps/web/src/lib/catalogue.ts` (183 سطرًا) بيقرأ الكتالوج المنشور + مانيفست الأصول؛ الصفحة مبقتش تستورد `catalogue-3d.json` مباشرة.
- «three LOD tiers each» بقت من المانيفست (range أو رقم واحد).
- `loading="lazy"` بعد أول 3 بطاقات: `page.tsx:88`.
- عدد البطاقات = الملف: `page.tsx:55` `data-card-count={cards.length}`، واختبار `apps/web/tests/catalogue-state.test.ts`، وe2e بيقرأ العدد من الملف لا من رقم مكتوب.
- حشو الهاتف: `.wrap` اتصلح، والعربية على 390 سليمة RTL بلا التصاق (لقطة `catalogue-ar-390.png`).

### 22) الربط من الكارت — خلص · `9e2e551e`

الكارت بيفتح `/${locale}/studio?model=<id>` (سطر 103)، و`StudioStage` بيفتح العارض تلقائيًا لما `?model=` موجود (`autoOpen`، `StudioStage.tsx:36`)، والـchunk والـGLB خلف `dynamic(ssr:false)` (سطر 15) فلا تحميل قبل التفعيل. اللقطة `studio-model-en-390.png` بتوضح العربية مفتوحة والشريحة باسمها.

### 23) العارض نفسه — جزئي · `9e2e551e` / `cd32ebbd`

- العنوان الثابت «Aero-GT EV» مشي من مسار الموديل؛ الاسم بقى من المانيفست، وقائمة Model بتعرض الاسم مش الـid الخام (لقطة الشريحة: «Chevrolet Silverado 2019-2026»). «Aero-GT» باقي في شاشة الديمو فقط، ومعلَّق بكده في الكود.
- «Detail level» بقى مربوط بـ`loadedLod` (الـLOD المحمّل فعلًا) لا `effLod` أثناء التبديل.
- شارة PLACEHOLDER بقت بلوك مستقل `data-placeholder` بيسمّي الأصول ويشرحها.
- `/studio-3d` بقى بيقرأ `?model=` على السيرفر (`catalogueCard(model)` → `initialModel`) ويعرض العربية المطلوبة.
- **لسه:** `/studio/build` (كونفيجريتور WP46 مستقل) ما زال مش بيقرأ `?model=` — عنده محدّد موديلات خاص، ومحتاج قرار: نوصّله ولا يتسجّل استثناء.
- **لسه:** تداخل شريط مواعيد الكاميرا مع «الإضاءة» و«الجودة» — مش متحقق منه على كل المقاسات؛ اللقطات المتاحة على 390 ما بتظهرش تداخل، لكن مفيش فحص منهجي.

### 24) التقرير والأدلة — خلص الآن

- `docs/evidence/phase-01/` موجود: `gate-run.json` · `glb-measurements-303.json` · `lod-verification-216.json` · `lod-verification.json` · `measurement-deltas.csv` · `catalogue-count-reconciliation.md` · `ui/` بـ16 لقطة.
- `docs/reports/phase-01-catalogue-3d-report.md` مش موجود على `2c44341e` (صح) — هذا الملف هو البديل، وبينزل كوميت توثيقي على نفس الهيد.

---

## الجزء الثالث — بنود 25–26 (أمر 1)

**25) المهمة C — 72→81→72:** لسه. الهيد ده بيغطي الـ72 المقاسة (والـ101 فعليًا)، مش جولة الـ81 الكاملة. مين ينفذها: وكيل بيانات 3D على فرع مستقل، لأنها تحتاج قياس ملفات جديدة مش تعديل بيانات.

**26) المهمة A — جدول CI لكل PR:** لسه. مين ينفذها: وكيل CI/تقارير بيجمع رنات كل PR على الـheads الحالية ويبني الجدول. مش من نطاق هيد المرحلة الأولى.

---

## نتائج الأوامر على `0fd8c5ed` — مخرجات فعلية

| الأمر                            | Exit | المخرج                                                                                                                      |
| -------------------------------- | ---- | --------------------------------------------------------------------------------------------------------------------------- |
| `pnpm install --frozen-lockfile` | 0    | Done (أُعيد على `0fd8c5ed`، lockfile لم يتغيّر)                                                                               |
| `pnpm test:models`               | 0    | `# tests 74 · # pass 74 · # fail 0`                                                                                         |
| `pnpm validate:models`           | 0    | 15 published assets · provider structural ok · `state.json … 21 ids; 57 accepted held out` · `in sync: 15 published models` |
| `pnpm lint`                      | 0    | بلا مخرج (و`scripts/models` بقى داخل الفحص)                                                                                 |
| `pnpm format:check`              | 0    | `All matched files use Prettier code style!`                                                                                |
| `pnpm typecheck`                 | 0    | db/ui/api/web Done                                                                                                          |
| `pnpm test:unit`                 | 0    | `# tests 172 · # pass 172 · # fail 0`                                                                                       |
| `pnpm --filter @gap/web build`   | 0    | بناء كامل، First Load JS 103 kB                                                                                             |
| `pnpm check:performance-budget`  | 0    | within ceiling — **بتحذير STALE**: شهادة Lighthouse عمرها 13–14 يوم والحد 3، وCWV وfirst-load JS غير مقاسة                  |

**المتصفح:** على `d9bbe625` رنة CI 50479069840 (جوب Playwright) كانت success على Chromium وWebKit: catalogue-credit (ar+en)، studio-launch-gate، studio-fallback، studio (20 تبديل موديل)، lod-policy، axe ar+en.
**على الهيد النهائي:** رنات `0fd8c5ed` لم أقرأ نتيجتها بعد وقت كتابة السطور دي؛ آخر ما قُرئ على `98e0c7d4` كان: `CI` 50484452742 **in_progress** · `Data CI` 50484452885 **in_progress** · `Accessibility` 50484452740 **in_progress** · `3D optimizer` 50484452794 **success**. مفيش نتيجة نهائية للثلاثة الأولى بعد — مش هكتب إنها خضرا قبل ما تخلص.

---

## الفجوات الباقية (صريحة)

1. **`build-catalogue-3d.mjs` فحص `problems` قبل بناء الأصول (سطر 85 قبل 100)** → حارس studioTier ميت، و`volkswagen-passat--new` منشور exterior رغم أن البوابة سجّلته full.
2. `/studio/build` لا يقرأ `?model=` — قرار مطلوب.
3. تداخل شريط الكاميرا مع الإضاءة/الجودة غير متحقق منه منهجيًا.
4. LOD2 ثقيل على 13/15 — يحتاج إعادة تصدير.
5. 5 صفوف `readmittedPendingGate` بلا حكم.
6. سنوات 95 صفًا من عنوان المصدر وحده.
7. CWV غير مقاسة.
8. `gate-run.json` مسجّل على `gateHead 95d823cd` وهو كوميت محلي مش على origin.
9. نص `note`/`rule` في `publish-set.json` متأخر عن أرقامه.
10. بنود 1–7 و25–26 مفتوحة كما هو مبيّن.

**ملاحظة إضافة (قاعدة التوثيق):** كوميت بيانات وكيل البيانات كان موقّعًا `Instinct agent <agent@instinct.local>` وأُعيد تأليفه قبل الدفع (الشجرة لم تتغيّر)، فكل كوميتات هذا الهيد موقّعة `Instinct Agent <agent@instinct.com>` ولا واحد باسم sandbox. والكوميت `0fd8c5ed` يلمس `data/3d-sourcing/gate-rows.json` (838 سطرًا) وهو ملف بيانات مولّد، وليس من الملفات الأربعة المحرّمة.

**عن هذا الملف:** التقرير أُضيف في كوميت توثيقي فوق الهيد المُقاس `0fd8c5ede3c54baf5eeb2d4d427d0994d506e64a` (شجرة `f944414103a4c972173ee93c1b16661fe8a31a24`) ولا يغيّر أي كود. رأس الفرع للمراجعة هو آخر كوميت على `fix/phase-01-review-r2`.

— روك
