# WP45b خطوات ٢–٥ — ملف الأدلة

**توثيق وأدلة فقط.** مفيش تغيير كود، مفيش تغيير بيانات، مفيش seeder، مفيش دمج، مفيش نشر.

| البند | القيمة |
| --- | --- |
| الفرع | `docs/wp45b-steps-2-5-evidence` |
| الأساس | `22b6b3e88382ca0f6ad7ebd8670cf46b904253d5` (هيد خطوة ١ الموافَق عليه) |
| المصادر المقروءة | `docs/evidence/wp45b-post-merge/*.json` · `scripts/service-centers/wp45b-data.ts` · `scripts/service-centers/centers.ts` · `scripts/service-centers/audit.ts` · `scripts/service-centers/README.md` · `docs/reports/wp45b-post-merge-audit-step-1.md` |

كل رقم تحت جنبه الملف والسطر أو الأمر اللي بيطلعه. اللي مش موجود في ملف بيتسمّى **فجوة مصدر**، ومش بيتقفل بوصف.

## 0. أوامر إعادة الإنتاج

```bash
# عدّاد العربي كما يطبعه audit.ts (محفوظ من تشغيل 19 ديسمبر على 84b6e876)
jq '.arabic' docs/evidence/wp45b-post-merge/audit-84b6e876.json
# => {"nameAr":60,"cityAr":97,"both":58,"nameArSourced":9,"cityArSourced":97,"nameArNeedsReview":40}

# الصفوف بلا اسم عربي
jq '[.[] | select((.nameAr // "") == "")] | length' docs/evidence/wp45b-post-merge/rows-84b6e876.json
# => 40

# الصفوف بلا مدينة عربية
jq '[.[] | select((.cityAr // "") == "")] | map(.name)' docs/evidence/wp45b-post-merge/rows-84b6e876.json
# => ["BMW Center Almaza","BMW Center North Coast","Renault GTZ Motors"]

# قاعدتا العنوان كما هما مكتوبتان في الملف
jq '{A: [.["7411ebba"][] | select(.ruleA_address_lacks_city)] | length, B: [.["7411ebba"][] | select(.ruleB_nameAr_lacks_city)] | length}' docs/evidence/wp45b-post-merge/address-rules.json
# => {"A":16,"B":16}
jq '{A: [.["84b6e876"][] | select(.ruleA_address_lacks_city)] | length, B: [.["84b6e876"][] | select(.ruleB_nameAr_lacks_city)] | length}' docs/evidence/wp45b-post-merge/address-rules.json
# => {"A":15,"B":24}
```

## 1. خطوة ٢ — التسع فجوات وقاعدة العنوان

| # | الفجوة | الحالة | الدليل (ملف:سطر / أمر) |
| --- | --- | --- | --- |
| 1 | 40 صفًا بلا اسم عربي | **مقفولة كقياس** · القرار مفتوح للمراجع | `audit.ts:64` (`nameArNeedsReview` = الصفوف اللي `nameAr === null`) · `audit-84b6e876.json` `.arabic.nameArNeedsReview = 40` · القائمة كاملة في `wp45b-data.ts:2639` (`WP45B_NAME_AR_REVIEW`، 40 مفتاحًا، كلهم موجودون في الصفوف) · أمر `jq` في §0 |
| 2 | 51 اسمًا عربيًا قديمًا بلا اقتباس لكل قيمة | **فجوة مصدر** | 60 − 9 = 51. الـ9 فقط لهم `fieldSources.nameAr` مبني في `centers.ts:1085-1093`؛ الـ51 ما ليهمش أي اقتباس في أي ملف. إغلاقها يحتاج قراءة صفحات أو تغيير بيانات → **وقفة** |
| 3 | 9 صفوف بعنوان غير مطابق | **فجوة مصدر** | الرقم 9 **مُلائَم لا مُعاد إنتاجه**: تقرير خطوة ١ السطر 186 بيقول «a fitted number, not a reproduced one»، والسطور 188–201 فيها قائمة التسعة بالاسم. القواعد المكتوبة في `address-rules.json` بتطلّع 16 (A) و16 (B) عند `7411ebba` — مش 9 |
| 4 | Honda 19811 مصنَّف في النص فقط | **فجوة كود** | مفيش حقل منظّم لنوع الهاتف في `CenterInput` (`centers.ts` — لا يوجد `phoneKind`). الإغلاق يحتاج تغيير كود → **وقفة** |
| 5 | 3 صفوف بلا `cityAr` | **مقفولة بدليل** | الأسماء الثلاثة من أمر §0؛ السبب: `BMW Center Almaza` (city = Almaza) و`BMW Center North Coast` (city = Sidi AbdelRahman) مالهمش مدخل في `WP45B_CITY_AR` (`wp45b-data.ts:2545`)، و`Renault GTZ Motors` مالهاش قيمة `city` أصلًا — `README.md:97` |
| 6 | مخرجات `audit.ts` لا تطابق README | **مقفولة بدليل** (الصياغة مصححة، والتوقيع للمراجع) | `audit.ts:50-70` بيطبع عدّادات فقط، ولا يسرد صفوفًا؛ و`README.md:151` بقى بيقول نفس الكلام حرفيًا. التصحيحات الخمسة في `wp45b-post-merge-audit-step-1.md` §G |
| 7 | رقم 9 غير قابل لإعادة الإنتاج | **فجوة مصدر** | نفس البند 3: الملف المرفق يعطي 16/16 عند `7411ebba` و15/24 عند `84b6e876`؛ مفيش قاعدة مكتوبة تعطي 9. الرقم **مُلائَم** (تقرير خطوة ١ السطر 186) وله **قائمة صفوف** في §F السطور 188–201، فالاعتراض على إعادة الإنتاج، مش على غياب قائمة |
| 8 | README 118–125 بيشير إلى `d4619fb3` | **مقفولة بدليل** | `README.md:118-131`: الكتلة معلَّمة «Historical, before the merge» و«those CI numbers describe that merge commit, not a later one»، و`d4619fb3` مذكور في السطر 129 كمرجع تاريخي |
| 9 | تناقض التأليف بين جسم PR وREADME:149 | **مقفولة بالأرقام** (القرار للمالك) | الجدول في `scripts/service-centers/README.md` اتكتب من git: **11 كوميت دخلوا بـ#261 (`406f9c80..3962ffb2`)، منهم 2 دمج، فالتأليف 9 = 3 Rook + 6 Instinct Agent** (وبحقل المؤلف على الـ11: 3 Rook + 8 Instinct Agent). الـ`0423534` اللي كان في الجدول **مش موجود في الريبو** واتشال. هل التأليف ده يمشي: قرار مالك |

### 1.1 قاعدة العنوان — اللي بيتقاس واللي مش بيتقاس

| القاعدة | عند `7411ebba` | عند `84b6e876` | المصدر |
| --- | ---: | ---: | --- |
| `ruleA_address_lacks_city` | 16 | 15 | `address-rules.json` (أمر §0) |
| `ruleB_nameAr_lacks_city` | 16 | 24 | `address-rules.json` (أمر §0) |
| الاتنين مع بعض | 4 | 5 | `address-rules.json` (حقلان في نفس الصف) |

**الرقم 18 — مُفسَّر في ملف:** تقرير خطوة ١ §F، السطر 181، بيعرّف قاعدة B بالنص: «`nameAr` does not contain the Arabic name of `city` | 18 (16 + 2 rows whose city has no Arabic value) | 26 (24 + the same 2)». يعني القاعدة **مكتوبة** والتكوين (16 + 2) **مكتوب**، فالـ18 **مُفسَّر**، ومش «رقم غير مفسَّر في أي ملف». اللي بيتكرر من الملف المحفوظ `address-rules.json` هو **16**، لأن الملف عند `7411ebba` مافيهوش `cityAr` لأي صف (100 من 100 فاضي)، فالصفان الزائدان مش قابلين للتحديد من الملف وحده؛ الـ18 بيتكرر من نص القاعدة + العدد 2 في التقرير. **مش هعدّل تقرير خطوة ١.**

**نتيجة خطوة ٢:** 5 فجوات مقفولة بدليل (1 كقياس، 5، 6، 8، 9) · 2 فجوات مصدر (2، 3/7) · 1 فجوة كود (4). **رقم 18 خرج من قائمة الوقفات** لأنه مُفسَّر بقاعدة مكتوبة (§1.1 أعلاه). الفجوتان 3/7 متطابقتان في السبب.
## 2. خطوة ٣ — مجموعتا العربي

**الفصل بين المقاس وغير المقروء:** «مسجَّل» معناه إن المصدر مكتوب على الصف، مش إن فيه سجل قراءة لكل قيمة — الحدّ ده مذكور في §7.5، والاتنين ميقولوش حاجة مختلفة.

| المجموعة | العدد | الحالة |
| --- | ---: | --- |
| أسماء عربية **مسجَّلة** بمصدرها — المصدر مسجّل، مش سجل قراءة | **9** | مقاسة كعدد · لكل واحدة: `sourceKey` + اقتباس (الاسم كما تطبعه الصفحة) + تاريخ `2026-12-19` · حدود القراءة في §7.5 |
| أسماء عربية قديمة بلا اقتباس لكل قيمة | **51** | **غير مقروءة** · لا مصدر لكل قيمة، ولا اقتباس، ولا تاريخ |
| صفوف بلا اسم عربي، ولكل واحد سبب مكتوب | **40** | **غير مقروءة** · السبب في `WP45B_NAME_AR_REVIEW` (`wp45b-data.ts:2639`) |
| مدن عربية **مسجَّلة** بمصدرها — المصدر مسجّل، مش سجل قراءة | **97** | مقاسة كعدد · `sourceKey` + اقتباس + تاريخ `2026-12-19` · حدود القراءة في §7.5 |
| صفوف بلا مدينة عربية | **3** | غير مقروءة · السبب في §1 بند 5 |

**حقيقة التاريخ — مهمة:** كل قيمة عربية بتاخد نفس التاريخ `2026-12-19` من ثابت واحد (`CITY_AR_FETCHED_AT`، `centers.ts:1107`)، وهو نفس التاريخ اللي بيتكتب في `fieldSources.cityAr` و`fieldSources.nameAr` (`centers.ts:1069` و`1089`). يعني التاريخ ده **تاريخ ثابت للحزمة، مش تاريخ سحب لكل قيمة على حدة**. شرط «تاريخ سحب لكل قيمة» مش متحقق في البيانات الحالية، وإغلاقه يحتاج تغيير بيانات → **وقفة**.

### 2.1 الـ9 أسماء عربية المسجَّلة

| # | المركز | الاسم العربي | المصدر | الاقتباس | التاريخ |
| ---: | --- | --- | --- | --- | --- |
| 1 | Toyota Egypt - Abu Rawash | تويوتا مصر -أبو رواش | `toyota-eg-feed-ar` — Toyota Egypt locator feed (Arabic) | «تويوتا مصر -أبو رواش» | 2026-12-19 |
| 2 | Toyota Service - Abo Samra For Cars (Al-Arish) | أبو سمرة للسيارات | `toyota-eg-feed-ar` — Toyota Egypt locator feed (Arabic) | «أبو سمرة للسيارات» | 2026-12-19 |
| 3 | Toyota Service - UNITED AUTOMOTIVE CO.FOR CAR (Tanta) | الشركة المتحدة لتجارة السيارات و الاستيراد و التصدير | `toyota-eg-feed-ar` — Toyota Egypt locator feed (Arabic) | «الشركة المتحدة لتجارة السيارات و الاستيراد و التصدير» | 2026-12-19 |
| 4 | Toyota Service - Professional Auto (Suez) | بروفيشنال اوتو | `toyota-eg-feed-ar` — Toyota Egypt locator feed (Arabic) | «بروفيشنال اوتو» | 2026-12-19 |
| 5 | Toyota Service - Abou Heta for I&E. & T. Cars (Hurgada) | شركة أبوحتة لتجارة السيارات والاستيرادو التصدير | `toyota-eg-feed-ar` — Toyota Egypt locator feed (Arabic) | «شركة أبوحتة لتجارة السيارات والاستيرادو التصدير» | 2026-12-19 |
| 6 | Toyota Service - Abou Heta for I&E. & T. Cars (Beba) | شركة أبوحتة لتجارة السيارات والاستيرادو التصدير | `toyota-eg-feed-ar` — Toyota Egypt locator feed (Arabic) | «شركة أبوحتة لتجارة السيارات والاستيرادو التصدير» | 2026-12-19 |
| 7 | Toyota Service - GAM (Katameya) | الشركة العالمية لصيانة السيارات (⁦GAM⁩) | `toyota-eg-feed-ar` — Toyota Egypt locator feed (Arabic) | «الشركة العالمية لصيانة السيارات (⁦GAM⁩)» | 2026-12-19 |
| 8 | Mitsubishi - Petro Group for trading (Alexandria) | بترو جروب - لخدمة وصيانة السيارات | `mitsubishi-eg-dealer-locator-ar` — Mitsubishi Egypt dealer locator (Arabic) | «بترو جروب - لخدمة وصيانة السيارات» | 2026-12-19 |
| 9 | Mitsubishi - Karnak Company (Qena) | شركة الكرنك | `mitsubishi-eg-dealer-locator-ar` — Mitsubishi Egypt dealer locator (Arabic) | «شركة الكرنك» | 2026-12-19 |

### 2.2 الـ51 اسمًا القديمة — بلا اقتباس وبلا تاريخ

| # | المركز | الاسم العربي | المصدر | الاقتباس | التاريخ |
| ---: | --- | --- | --- | --- | --- |
| 1 | Toyota Egypt Care Center - El Abaseya | مركز خدمة تويوتا مصر - العباسية | — | — | — |
| 2 | Toyota Egypt Care Center - Sheikh Zayed | مركز خدمة تويوتا مصر - الشيخ زايد | — | — | — |
| 3 | Kia Service Center - Roxy Heliopolis | مركز خدمة كيا - روكسي مصر الجديدة | — | — | — |
| 4 | Kia Service Center - Kattameya | مركز خدمة كيا - القطامية | — | — | — |
| 5 | Kia Service Center - Sheikh Zayed | مركز خدمة كيا - الشيخ زايد | — | — | — |
| 6 | BMW Center Kattameya | مركز بي إم دبليو - القطامية | — | — | — |
| 7 | BMW Center Almaza | مركز بي إم دبليو - الماظة | — | — | — |
| 8 | BMW Center Abo Rawash | مركز بي إم دبليو - أبو رواش | — | — | — |
| 9 | Diamond Motors Abo Rawash (Mitsubishi) | دياموند موتورز أبو رواش - ميتسوبيشي | — | — | — |
| 10 | Diamond Motors Maadi (Mitsubishi) | دياموند موتورز المعادي - ميتسوبيشي | — | — | — |
| 11 | Kia Service Center - Mokattam | القاهرة - مركز خدمة كيا المقطم | — | — | — |
| 12 | Kia Service Center - New Cairo (Fifth Settlement) | القاهرة الجديدة - مركز خدمة كيا - التجمع الخامس | — | — | — |
| 13 | Kia Service Center - El-Amereya | الإسكندرية - مركز خدمة كيا العامرية | — | — | — |
| 14 | Kia Service Center - Smouha | الإسكندرية - مركز خدمة كيا سموحة | — | — | — |
| 15 | Kia Service Center - Asyut | أسيوط - مركز خدمة كيا أسيوط | — | — | — |
| 16 | Kia Service Center - Sheraton | القاهرة - مركز خدمة كيا شيراتون | — | — | — |
| 17 | Kia Service Center - New Cairo (Ring Road) | القاهرة - مركز خدمة كيا - القاهرة الجديدة (الطريق الدائري) | — | — | — |
| 18 | Kia Service Center - Madinaty | القاهرة - مركز خدمة كيا - مدينتي | — | — | — |
| 19 | Chery Service Center - GB-Abo Rawash | مركز خدمة شيري - أبو رواش | — | — | — |
| 20 | Chery Service Center - GB-Amriya | مركز خدمة شيري - العامرية | — | — | — |
| 21 | Chery Service Center - GB-Assiut | مركز خدمة شيري - أسيوط | — | — | — |
| 22 | Chery Service Center - GB-Hurghada | مركز خدمة شيري - الغردقة | — | — | — |
| 23 | Chery Service Center - GB-Kaloiub | مركز خدمة شيري - القليوبية | — | — | — |
| 24 | Chery Service Center - GB-Katameya | مركز خدمة شيري - القطامية | — | — | — |
| 25 | Chery Service Center - GB-Menya | مركز خدمة شيري - المنيا | — | — | — |
| 26 | Chery Service Center - GB-Obour | مركز خدمة شيري - العبور | — | — | — |
| 27 | Chery Service Center - GB-Sharm El-Sheikh | مركز خدمة شيري - شرم الشيخ | — | — | — |
| 28 | Chery Service Center - GB-Sohag | مركز خدمة شيري - سوهاج | — | — | — |
| 29 | Chery Service Center - GB-Suez | مركز خدمة شيري - السويس | — | — | — |
| 30 | Chery Service Center - GB-Tanta | مركز خدمة شيري - طنطا | — | — | — |
| 31 | Chery Authorized Service Center - Abo Al Fotouh K28 | مركز خدمة شيري المعتمد - أبو الفتوح، كيلو ٢٨ | — | — | — |
| 32 | Chery Authorized Service Center - Aboul Fotouh | مركز خدمة شيري المعتمد - أبو الفتوح، العمرانية | — | — | — |
| 33 | Chery Authorized Service Center - Delta | مركز خدمة شيري المعتمد - دلتا، طلخا | — | — | — |
| 34 | Chery Authorized Service Center - El Beshlawy | مركز خدمة شيري المعتمد - البشلاوي، دمنهور | — | — | — |
| 35 | Chery Authorized Service Center - Elite Auto | مركز خدمة شيري المعتمد - إيليت أوتو، قويسنا | — | — | — |
| 36 | Chery Authorized Service Center - New Car service | مركز خدمة شيري المعتمد - نيو كار | — | — | — |
| 37 | Mitsubishi Service Center - Diamond Motors Point Avenue | القاهرة - مركز خدمة ميتسوبيشي - داياموند موتورز، بوينت أفينيو | — | — | — |
| 38 | Mitsubishi Service Center - CIG | القاهرة - مركز خدمة ميتسوبيشي - المجموعة الصناعية التجارية | — | — | — |
| 39 | BMW Center Motor City | مركز بي إم دبليو - موتور سيتي | — | — | — |
| 40 | BMW Center Glory Square | مركز بي إم دبليو - جلوري سكوير | — | — | — |
| 41 | BMW Center Alexandria | مركز بي إم دبليو - الإسكندرية | — | — | — |
| 42 | BMW Center North Coast | مركز بي إم دبليو - الساحل الشمالي | — | — | — |
| 43 | Toyota Egypt - El Alamein | تويوتا مصر - العلمين | — | — | — |
| 44 | Toyota Egypt - Moharam Beik | تويوتا مصر - محرم بك | — | — | — |
| 45 | Toyota Egypt - Sharm El Sheikh | تويوتا مصر - شرم الشيخ | — | — | — |
| 46 | Toyota Egypt - Ismailia | تويوتا مصر - الإسماعيلية | — | — | — |
| 47 | Toyota Egypt - Sadat | تويوتا مصر - السادات | — | — | — |
| 48 | Toyota Egypt - Mansoura | تويوتا مصر - المنصورة | — | — | — |
| 49 | Toyota Egypt - El Dokki | تويوتا مصر - الدقي | — | — | — |
| 50 | Toyota Egypt - Maadi | تويوتا مصر - المعادي | — | — | — |
| 51 | Toyota Egypt - Joseph Tito | تويوتا مصر - جوزيف تيتو | — | — | — |

### 2.3 الـ40 صفًا بلا اسم عربي — السبب لكل واحد

| # | المركز | السبب (نص `WP45B_NAME_AR_REVIEW`) |
| ---: | --- | --- |
| 1 | Renault Mohandseen - EIM | Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review. |
| 2 | Renault Obour - EIM | Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review. |
| 3 | Renault Kattamia - EIM | Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review. |
| 4 | Renault Abu Rawash - EIM | Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review. |
| 5 | Renault Amerya - EIM | Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review. |
| 6 | Renault Semoha - EIM | Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review. |
| 7 | Renault Arab Mechanics | Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review. |
| 8 | Renault French Motors - El-Shorouk 2 | Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review. |
| 9 | Renault French Motors - El-Rehab City | Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review. |
| 10 | Renault Othman Motors | Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review. |
| 11 | Renault EGI Auto "Gaweesh And Eissa" | Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review. |
| 12 | Renault El-Adawy - Tanta | Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review. |
| 13 | Renault El-Adawy - Damietta | Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review. |
| 14 | Renault GTZ Motors | Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review. |
| 15 | Renault El-Dawlia Auto | Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review. |
| 16 | Renault Sun Gear | Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review. |
| 17 | Renault Malik Anas Center | Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review. |
| 18 | Renault IFG Service Center | Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review. |
| 19 | Renault I Max Ragheb | Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review. |
| 20 | Renault Jet Service | Renault Egypt publishes its locator in English only (the ar page returns 404 and the dealer feed has no Arabic field), so no Arabic name can be read. Needs review. |
| 21 | Ford - ALJ Obour City | Ford Egypt publishes its branch page in English only, so no Arabic name can be read. Needs review. |
| 22 | Ford - Abu Rawash | Ford Egypt publishes its branch page in English only, so no Arabic name can be read. Needs review. |
| 23 | Ford - Great Automotive | Ford Egypt publishes its branch page in English only, so no Arabic name can be read. Needs review. |
| 24 | Ford - Kattameya Service Center | Ford Egypt publishes its branch page in English only, so no Arabic name can be read. Needs review. |
| 25 | Ford - El Gendy Motors | Ford Egypt publishes its branch page in English only, so no Arabic name can be read. Needs review. |
| 26 | Ford - Green Plaza | Ford Egypt publishes its branch page in English only, so no Arabic name can be read. Needs review. |
| 27 | Ford - Al Watanya Car Service | Ford Egypt publishes its branch page in English only, so no Arabic name can be read. Needs review. |
| 28 | Ford - Al Aksa | Ford Egypt publishes its branch page in English only, so no Arabic name can be read. Needs review. |
| 29 | Opel - Mansour – New Cairo | Opel’s Arabic locator lists the network, but its rows carry no phone and run in a different order from the English table, so this row cannot be tied to one Arabic row. Needs review. |
| 30 | Opel - Mansour – Abu Rawash | Opel’s Arabic locator lists the network, but its rows carry no phone and run in a different order from the English table, so this row cannot be tied to one Arabic row. Needs review. |
| 31 | Opel - Mansour – Amreya | Opel’s Arabic locator lists the network, but its rows carry no phone and run in a different order from the English table, so this row cannot be tied to one Arabic row. Needs review. |
| 32 | Opel - Mansour – Assiut (Bani Ghaleb) | Opel’s Arabic locator lists the network, but its rows carry no phone and run in a different order from the English table, so this row cannot be tied to one Arabic row. Needs review. |
| 33 | Honda CFC Showroom - Service Center - Spare Parts | Honda Egypt publishes its locations page in English only (the ar path returns 404), so no Arabic name can be read. Needs review. |
| 34 | Honda Obour - Service Center - Spare Parts | Honda Egypt publishes its locations page in English only (the ar path returns 404), so no Arabic name can be read. Needs review. |
| 35 | Kia - El Rayes - Sano Cars | Kia’s Arabic locator lists this branch, but the Arabic card carries no phone and its address is written in Arabic, so the row cannot be tied to that card by a language-neutral key. Needs review. |
| 36 | Kia - El Rawas Agoza 2 | Kia’s Arabic locator lists this branch, but the Arabic card carries no phone and its address is written in Arabic, so the row cannot be tied to that card by a language-neutral key. Needs review. |
| 37 | Kia - El Omda Auto | Kia’s Arabic locator lists this branch, but the Arabic card carries no phone and its address is written in Arabic, so the row cannot be tied to that card by a language-neutral key. Needs review. |
| 38 | Kia - Glow | Kia’s Arabic locator lists this branch, but the Arabic card carries no phone and its address is written in Arabic, so the row cannot be tied to that card by a language-neutral key. Needs review. |
| 39 | Kia - Korean Center | Kia’s Arabic locator lists this branch, but the Arabic card carries no phone and its address is written in Arabic, so the row cannot be tied to that card by a language-neutral key. Needs review. |
| 40 | Kia - Abu Hetta Hurgada - Service Centre | Kia’s Arabic locator lists this branch, but the Arabic card carries no phone and its address is written in Arabic, so the row cannot be tied to that card by a language-neutral key. Needs review. |

### 2.4 المدن العربية — 97 قيمة و3 ناقصة

| # | المركز | المدينة (en) | المدينة (ar) | المصدر | الاقتباس | التاريخ |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | Toyota Egypt Care Center - El Abaseya | Cairo | القاهرة | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «القاهرة» | 2026-12-19 |
| 2 | Toyota Egypt Care Center - Sheikh Zayed | Sheikh Zayed | الشيخ زايد | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «الشيخ زايد» | 2026-12-19 |
| 3 | Kia Service Center - Roxy Heliopolis | Cairo | القاهرة | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «القاهرة» | 2026-12-19 |
| 4 | Kia Service Center - Kattameya | Cairo | القاهرة | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «القاهرة» | 2026-12-19 |
| 5 | Kia Service Center - Sheikh Zayed | Giza | الجيزة | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «الجيزة» | 2026-12-19 |
| 6 | BMW Center Kattameya | Maadi | المعادي | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «المعادي» | 2026-12-19 |
| 7 | BMW Center Abo Rawash | Abo Rawash | أبو رواش | `ar-wiki-abu-rawash` — أبو رواش (Arabic Wikipedia) | «أبو رواش» | 2026-12-19 |
| 8 | Diamond Motors Abo Rawash (Mitsubishi) | Giza | الجيزة | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «الجيزة» | 2026-12-19 |
| 9 | Diamond Motors Maadi (Mitsubishi) | Cairo | القاهرة | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «القاهرة» | 2026-12-19 |
| 10 | Kia Service Center - Mokattam | Cairo | القاهرة | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «القاهرة» | 2026-12-19 |
| 11 | Kia Service Center - New Cairo (Fifth Settlement) | New Cairo | القاهرة الجديدة | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «القاهرة الجديدة» | 2026-12-19 |
| 12 | Kia Service Center - El-Amereya | Alexandria | الإسكندرية | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «الإسكندرية» | 2026-12-19 |
| 13 | Kia Service Center - Smouha | Alexandria | الإسكندرية | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «الإسكندرية» | 2026-12-19 |
| 14 | Kia Service Center - Asyut | Asyut | أسيوط | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «أسيوط» | 2026-12-19 |
| 15 | Kia Service Center - Sheraton | Cairo | القاهرة | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «القاهرة» | 2026-12-19 |
| 16 | Kia Service Center - New Cairo (Ring Road) | Cairo | القاهرة | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «القاهرة» | 2026-12-19 |
| 17 | Kia Service Center - Madinaty | Cairo | القاهرة | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «القاهرة» | 2026-12-19 |
| 18 | Chery Service Center - GB-Abo Rawash | Abou Rawash | أبو رواش | `ar-wiki-abu-rawash` — أبو رواش (Arabic Wikipedia) | «أبو رواش» | 2026-12-19 |
| 19 | Chery Service Center - GB-Amriya | Amreya | العامرية | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «العامرية» | 2026-12-19 |
| 20 | Chery Service Center - GB-Assiut | Assuit | أسيوط | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «أسيوط» | 2026-12-19 |
| 21 | Chery Service Center - GB-Hurghada | Hurghada | الغردقة | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «الغردقة» | 2026-12-19 |
| 22 | Chery Service Center - GB-Kaloiub | Qalyoub | قليوب | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «قليوب» | 2026-12-19 |
| 23 | Chery Service Center - GB-Katameya | New cairo | القاهرة الجديدة | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «القاهرة الجديدة» | 2026-12-19 |
| 24 | Chery Service Center - GB-Menya | Naew Menia | المنيا الجديدة | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «المنيا الجديدة» | 2026-12-19 |
| 25 | Chery Service Center - GB-Obour | Obour | العبور | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «العبور» | 2026-12-19 |
| 26 | Chery Service Center - GB-Sharm El-Sheikh | Sharm el Sheikh | شرم الشيخ | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «شرم الشيخ» | 2026-12-19 |
| 27 | Chery Service Center - GB-Sohag | Sohag | سوهاج | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «سوهاج» | 2026-12-19 |
| 28 | Chery Service Center - GB-Suez | Suez | السويس | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «السويس» | 2026-12-19 |
| 29 | Chery Service Center - GB-Tanta | tanta | طنطا | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «طنطا» | 2026-12-19 |
| 30 | Chery Authorized Service Center - Abo Al Fotouh K28 | Abu Rawash | أبو رواش | `ar-wiki-abu-rawash` — أبو رواش (Arabic Wikipedia) | «أبو رواش» | 2026-12-19 |
| 31 | Chery Authorized Service Center - Aboul Fotouh | El Omrania | العمرانية | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «العمرانية» | 2026-12-19 |
| 32 | Chery Authorized Service Center - Delta | Talkha | طلخا | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «طلخا» | 2026-12-19 |
| 33 | Chery Authorized Service Center - El Beshlawy | Damanhour | دمنهور | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «دمنهور» | 2026-12-19 |
| 34 | Chery Authorized Service Center - Elite Auto | Quesna | قويسنا | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «قويسنا» | 2026-12-19 |
| 35 | Chery Authorized Service Center - New Car service | Ismailia | الإسماعيلية | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «الإسماعيلية» | 2026-12-19 |
| 36 | Mitsubishi Service Center - Diamond Motors Point Avenue | Cairo | القاهرة | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «القاهرة» | 2026-12-19 |
| 37 | Mitsubishi Service Center - CIG | Cairo | القاهرة | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «القاهرة» | 2026-12-19 |
| 38 | BMW Center Motor City | Kattameya | القطامية | `ar-wiki-qatameya` — القطامية (Arabic Wikipedia) | «القطامية» | 2026-12-19 |
| 39 | BMW Center Glory Square | Kattameya | القطامية | `ar-wiki-qatameya` — القطامية (Arabic Wikipedia) | «القطامية» | 2026-12-19 |
| 40 | BMW Center Alexandria | Alexandria | الإسكندرية | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «الإسكندرية» | 2026-12-19 |
| 41 | Toyota Egypt - El Alamein | El Alamein City | العلمين | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «العلمين» | 2026-12-19 |
| 42 | Toyota Egypt - Abu Rawash | Abou Rawash | أبو رواش | `ar-wiki-abu-rawash` — أبو رواش (Arabic Wikipedia) | «أبو رواش» | 2026-12-19 |
| 43 | Toyota Egypt - Moharam Beik | Moharem Bek | محرم بك | `ar-wiki-moharam-bek` — محرم بك (الإسكندرية) (Arabic Wikipedia) | «محرم بك» | 2026-12-19 |
| 44 | Toyota Egypt - Sharm El Sheikh | Sharm El Sheikh | شرم الشيخ | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «شرم الشيخ» | 2026-12-19 |
| 45 | Toyota Egypt - Ismailia | Ismailia | الإسماعيلية | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «الإسماعيلية» | 2026-12-19 |
| 46 | Toyota Egypt - Sadat | el sadat city | مدينة السادات | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «مدينة السادات» | 2026-12-19 |
| 47 | Toyota Egypt - Mansoura | Mansoura | المنصورة | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «المنصورة» | 2026-12-19 |
| 48 | Toyota Service - Abo Samra For Cars (Al-Arish) | Al-Arish | العريش | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «العريش» | 2026-12-19 |
| 49 | Toyota Service - UNITED AUTOMOTIVE CO.FOR CAR (Tanta) | Tanta | طنطا | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «طنطا» | 2026-12-19 |
| 50 | Toyota Service - Professional Auto (Suez) | Suez | السويس | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «السويس» | 2026-12-19 |
| 51 | Toyota Service - Abou Heta for I&E. & T. Cars (Hurgada) | Hurgada | الغردقة | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «الغردقة» | 2026-12-19 |
| 52 | Toyota Service - Abou Heta for I&E. & T. Cars (Beba) | Beba | ببا | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «ببا» | 2026-12-19 |
| 53 | Toyota Service - GAM (Katameya) | Katameya | القطامية | `ar-wiki-qatameya` — القطامية (Arabic Wikipedia) | «القطامية» | 2026-12-19 |
| 54 | Toyota Egypt - El Dokki | Dokki | الدقي | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «الدقي» | 2026-12-19 |
| 55 | Toyota Egypt - Maadi | Cairo | القاهرة | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «القاهرة» | 2026-12-19 |
| 56 | Toyota Egypt - Joseph Tito | Cairo | القاهرة | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «القاهرة» | 2026-12-19 |
| 57 | Renault Mohandseen - EIM | Giza | الجيزة | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «الجيزة» | 2026-12-19 |
| 58 | Renault Obour - EIM | Obour | العبور | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «العبور» | 2026-12-19 |
| 59 | Renault Kattamia - EIM | Cairo | القاهرة | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «القاهرة» | 2026-12-19 |
| 60 | Renault Abu Rawash - EIM | Abu Rawash | أبو رواش | `ar-wiki-abu-rawash` — أبو رواش (Arabic Wikipedia) | «أبو رواش» | 2026-12-19 |
| 61 | Renault Amerya - EIM | Amreya | العامرية | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «العامرية» | 2026-12-19 |
| 62 | Renault Semoha - EIM | Alexandria | الإسكندرية | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «الإسكندرية» | 2026-12-19 |
| 63 | Renault Arab Mechanics | Cairo | القاهرة | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «القاهرة» | 2026-12-19 |
| 64 | Renault French Motors - El-Shorouk 2 | El-Shorouk 2 | الشروق | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «الشروق» | 2026-12-19 |
| 65 | Renault French Motors - El-Rehab City | El-Rehab City | الرحاب | `ar-wiki-rehab` — الرحاب (القاهرة) (Arabic Wikipedia) | «الرحاب» | 2026-12-19 |
| 66 | Renault Othman Motors | El-Haram | الهرم | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «الهرم» | 2026-12-19 |
| 67 | Renault EGI Auto "Gaweesh And Eissa" | Cairo | القاهرة | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «القاهرة» | 2026-12-19 |
| 68 | Renault El-Adawy - Tanta | Tanta | طنطا | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «طنطا» | 2026-12-19 |
| 69 | Renault El-Adawy - Damietta | Damietta | دمياط | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «دمياط» | 2026-12-19 |
| 70 | Renault El-Dawlia Auto | Qena | قنا | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «قنا» | 2026-12-19 |
| 71 | Renault Sun Gear | Luxor | الأقصر | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «الأقصر» | 2026-12-19 |
| 72 | Renault Malik Anas Center | Aswan | أسوان | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «أسوان» | 2026-12-19 |
| 73 | Renault IFG Service Center | Suez | السويس | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «السويس» | 2026-12-19 |
| 74 | Renault I Max Ragheb | Sharm El-Sheikh | شرم الشيخ | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «شرم الشيخ» | 2026-12-19 |
| 75 | Renault Jet Service | Hurghada | الغردقة | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «الغردقة» | 2026-12-19 |
| 76 | Ford - ALJ Obour City | Obour City | العبور | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «العبور» | 2026-12-19 |
| 77 | Ford - Abu Rawash | Abu Rawash | أبو رواش | `ar-wiki-abu-rawash` — أبو رواش (Arabic Wikipedia) | «أبو رواش» | 2026-12-19 |
| 78 | Ford - Great Automotive | Alexandria | الإسكندرية | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «الإسكندرية» | 2026-12-19 |
| 79 | Ford - Kattameya Service Center | Cairo | القاهرة | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «القاهرة» | 2026-12-19 |
| 80 | Ford - El Gendy Motors | Tanta | طنطا | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «طنطا» | 2026-12-19 |
| 81 | Ford - Green Plaza | Alexandria | الإسكندرية | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «الإسكندرية» | 2026-12-19 |
| 82 | Ford - Al Watanya Car Service | Damietta | دمياط | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «دمياط» | 2026-12-19 |
| 83 | Ford - Al Aksa | Cairo | القاهرة | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «القاهرة» | 2026-12-19 |
| 84 | Opel - Mansour – New Cairo | New Cairo | القاهرة الجديدة | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «القاهرة الجديدة» | 2026-12-19 |
| 85 | Opel - Mansour – Abu Rawash | Abu Rawash | أبو رواش | `ar-wiki-abu-rawash` — أبو رواش (Arabic Wikipedia) | «أبو رواش» | 2026-12-19 |
| 86 | Opel - Mansour – Amreya | Amreya | العامرية | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «العامرية» | 2026-12-19 |
| 87 | Opel - Mansour – Assiut (Bani Ghaleb) | Bani Ghaleb | بني غالب | `ar-wiki-bani-ghalib` — بني غالب (Arabic Wikipedia) | «بني غالب» | 2026-12-19 |
| 88 | Honda CFC Showroom - Service Center - Spare Parts | Cairo | القاهرة | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «القاهرة» | 2026-12-19 |
| 89 | Honda Obour - Service Center - Spare Parts | Al-Obour | العبور | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «العبور» | 2026-12-19 |
| 90 | Mitsubishi - Petro Group for trading (Alexandria) | Alexandria | الإسكندرية | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «الإسكندرية» | 2026-12-19 |
| 91 | Mitsubishi - Karnak Company (Qena) | Qena | قنا | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «قنا» | 2026-12-19 |
| 92 | Kia - El Rayes - Sano Cars | Port Said | بورسعيد | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «بورسعيد» | 2026-12-19 |
| 93 | Kia - El Rawas Agoza 2 | Agouza | العجوزة | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «العجوزة» | 2026-12-19 |
| 94 | Kia - El Omda Auto | Qena | قنا | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «قنا» | 2026-12-19 |
| 95 | Kia - Glow | Manial | المنيل | `ar-wiki-manial` — المنيل (Arabic Wikipedia) | «المنيل» | 2026-12-19 |
| 96 | Kia - Korean Center | Banha | بنها | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «بنها» | 2026-12-19 |
| 97 | Kia - Abu Hetta Hurgada - Service Centre | Hurghada | الغردقة | `ar-wiki-cities-eg` — قائمة مدن مصر (Arabic Wikipedia) | «الغردقة» | 2026-12-19 |

| المركز | المدينة (en) | السبب |
| --- | --- | --- |
| BMW Center Almaza | Almaza | المدينة مش موجودة في `WP45B_CITY_AR` — مفيش قراءة عربية لها |
| BMW Center North Coast | Sidi AbdelRahman | نفس السبب |
| Renault GTZ Motors | (لا قيمة) | الصف مالهوش قيمة `city` أصلًا — `README.md:97` |
## 3. خطوة ٤ — README مقابل سلوك الأداة الفعلي

`audit.ts` (`scripts/service-centers/audit.ts:1-83`) بيطبع JSON واحد فيه: `total` · `placeholders` · `incomplete` · `complete` · `coverage` · `arabic` · `hoursByScope` · `multiBrand` · `brands` · `primaryByType` · `evidencePagesByType` · `sources` · `missing`. **مفيش فيه أي سرد صفوف عربية.**

| العبارة في المستندات | الصحيح؟ | الوضع الآن |
| --- | --- | --- |
| `audit.ts` بيحسب أرقام التقرير | نعم | `audit-84b6e876.json` بيطابق الأرقام العشرة |
| `audit.ts` بيسرد كل صف ناقص | نعم | `missing[]` فيه 38 صفًا بأسباب لكل حقل |
| جدول الصفوف في README يطابق `audit.ts` | نعم | 38 صفًا، نفس الأسماء ونفس الأسباب |
| الجدول «مُولَّد من `audit.ts` فلا ينحرف» | **لا** | العبارة دي كانت في `docs/reports/m2-wp45b-centers-report.md`؛ الصياغة الحالية في السطر 19: «These numbers are `audit.ts` output on this head, not a restatement». الجدول مكتوب بيد ومطابق اليوم |
| «`audit.ts` بيسرد في بلوك `arabic` كل صف اسمه أو مدينته ناقصة» | **لا** | البلوك ستة عدّادات بس، بلا صفوف. اتصلح في `README.md:151` |
| `pnpm test:centers` «16 من 16» | **لا** | 18 اختبارًا، 18 ناجحًا — `README.md:121` |
| نتائج CI على `d4619fb3` بتوصف الهيد المراجَع | **مضلِّلة** | الكتلة اتعلّمت «Historical, before the merge» وأضيفت نتائج هيد الدمج بأرقامها — `README.md:118-131` |
| «17 موقعًا عندها دليل لأكثر من ماركة» | نعم (17 **صفًا**، مش موقعًا) | `multiBrand 17`؛ الصياغة زي ما هي ومعلَّمة في تقرير خطوة ١ §G |
| «42 اتبقوا و58 اتضافوا» | مش قابلة للفحص بالأداة | مقارنة تاريخية؛ مفيش مخرج أداة يثبتها أو ينفيها |
| «تسعة صفوف كسبت اسمًا عربيًا: سبعة تويوتا واتنين ميتسوبيشي» | نعم | مفاتيح `WP45B_NAME_AR` (`wp45b-data.ts:2602`) + `nameArSourced 9` |
| «Authorship was not rewritten» | **لا** | اتصلحت؛ انظر 149 تحت |

### 3.1 السطور 118–125 — بالاسم

`README.md:118` عنوان «Tests and CI results». `README.md:120-123` نتائج هيد الدمج `84b6e876` (18/18، وتشغيلات CI `50521963411` و`50521963421` و`50521963408` و`50521963419`). `README.md:125-131` الكتلة التاريخية: معلَّمة «Historical, before the merge»، وبتقول صريح إن `7411ebba` هو هيد التشغيل، وإن `d4619fb3` (السطر 129) هو كوميت الدمج اللي نتائج الـworkflows الأربعة بتخصه، «not a later one». يعني الإشارة لـ`d4619fb3` **بقت مؤطَّرة بتاريخها وبالهيد اللي تخصه**، مش معروضة كحالة حالية.

### 3.2 السطر 149 — بالاسم

الرقم 149 في تقرير خطوة ١ بيشير للسطر اللي كان بيقول «Authorship was not rewritten». بعد تصحيحات خطوة ١ **السطر ده اتحرك**: الصياغة الحالية في `README.md:155` بعد تصحيح 23 ديسمبر: «Eleven commits carry this branch's work: the eleven that came in through #261, `406f9c80..3962ffb2`. Two of them are merges, so nine are authoring commits» ويتبعها جدول بالكوميتات وأدوارها. الجدول القديم (ستة كوميتات + `0423534` اللي مش موجود في الريبو) اتشال. السطر 149 الآن هو أول فقرة «The centre name…». **الخلاصة:** التناقض اللي كان بين جسم PR والسطر اتصلح نصًا، لكن **رقم السطر اتغيّر** — فأي إحالة لـ«149» لازم تتقرأ بوصفها إحالة على الصياغة القديمة.

### 3.3 C-1 — بالاسم

`docs/reports/wp45b-post-merge-audit-step-1.md:103` — «C-1 — open: #252 has no merge commit of its own on phase-a's first-parent line». الحالة كما هي: `merge_commit_sha` بتاع #252 هو `7411ebba`، وأبوه `d4619fb3`، ومش على first-parent لـ`feat/vision-phase-a`؛ محتوى #252 دخل عن طريق #261. **مفيش حاجة اتغيرت في الشجرة**، والسؤال لسه مفتوح للمراجع. مفيش إصلاح ممكن من غير قرار: إما يتقبل الوضع (الدمج عن طريق #261) أو يتطلب إعادة دمج — والتانية ممنوعة صراحة.

## 4. خطوة ٥ — الشروط الاثنا عشر، في ملف واحد

| # | الشرط (نص البند 12) | الدليل | قابل لإعادة الإنتاج بـ |
| ---: | --- | --- | --- |
| 1 | ثبتت هوية النسخة المدمجة | `84b6e876` (tree `5f53925b576ea479b90a25f530b970aa0a6a5873`) · `3962ffb2` · `605bd3f2` — تقرير خطوة ١ §B و§C | `git log -1 --format='%H %T' <sha>` |
| 2 | ثبتت علاقة #252 و#261 | #261 دمج `84b6e876` (19 ديسمبر 18:12:15Z) و#252 دمج `7411ebba` (18:12:16Z) — §A وC-1 | GitHub API `/pulls/261` و`/pulls/252` |
| 3 | ثبتت Tree SHA | جدول §C: `605bd3f2` = `bb945673…`، `3962ffb2` و`84b6e876` = `5f53925b…` | `git rev-parse <sha>^{tree}` |
| 4 | أعيد تشغيل `audit.ts` على النسخة الحالية | `docs/evidence/wp45b-post-merge/audit-84b6e876.json` (تشغيل 19 ديسمبر) | `pnpm --filter @gap/db exec tsx ../../scripts/service-centers/audit.ts` |
| 5 | الأرقام قابلة لإعادة الإنتاج | §0 في هذا الملف: أوامر `jq` على الملفات المحفوظة | نفس الأوامر |
| 6 | معنى 43 و57 و100 واضح | §E في تقرير خطوة ١ + `README.md` (100/62/38، و43 كنسخة سابقة، و57 حساب فقط) | قراءة §E |
| 7 | 62 موثَّق دون تعميمه | `audit-84b6e876.json` `.complete = 62`، و`README.md` بيقول 62 = الصفوف اللي فيها العنوان والهاتف والمدينة والمواعيد | `jq '.complete' …/audit-84b6e876.json` |
| 8 | فحص رقم التسعة ومنهجيته | §1 في هذا الملف: القواعد المكتوبة تعطي 16/16 عند `7411ebba` و15/24 عند `84b6e876`؛ **9 مُلائَمة لا مُعاد إنتاجها**، وله قائمة صفوف في §F السطور 188–201 | أوامر §0 |
| 9 | الفجوات التسع موثَّقة دون إخفاء | تقرير خطوة ١ §H + §1 هنا (5 مقفولة بدليل · 2 فجوة مصدر · 1 فجوة كود · ورقم 18 مُفسَّر في §1.1) | قراءة §1 |
| 10 | README والتقرير متوافقان مع سلوك الأداة | §3 هنا: كل عبارة ووضعها الحالي | قراءة §3 |
| 11 | لا تغييرات غير مفسرة | كوميتات الفرع ده **توثيق فقط**: هذا الملف + جدول التأليف في `scripts/service-centers/README.md`؛ مفيش كود ولا بيانات ولا migrations | `git log --name-status origin/feat/vision-phase-a..HEAD` |
| 12 | لا دمج ولا نشر جديد | مفيش PR مني، مفيش merge، مفيش deploy؛ إعدادات Vercel وGitHub ما اتلمستش | `git ls-remote` على الـrefs |

## 5. وقفات — احتياج لتغيير كود أو بيانات

| # | الوقفة | السبب | اللي محتاجه |
| ---: | --- | --- | --- |
| 1 | إغلاق فجوة الـ51 اقتباسًا | مفيش اقتباس ولا تاريخ لكل قيمة في أي ملف | قراءة صفحات عربية (شغل مصادر) أو تغيير بيانات → قرار |
| 2 | إغلاق رقم 9 وقاعدة العنوان | 9 رقم **مُلائَم** وله قائمة صفوف (§7.3)، لكن مفيش قاعدة مكتوبة بتنتجه؛ والمكتوب في `address-rules.json` يعطي 16 | نص القاعدة من صاحبها، أو تغيير في ملف الأدلة → قرار |
| 3 | نوع الهاتف كحقل منظّم (19811 و16550 و19542 و19269 و16424) | مفيش حقل `phoneKind` في `CenterInput` | تغيير كود + بيانات → قرار |
| 4 | «تاريخ سحب لكل قيمة عربية» | التاريخ ثابت `2026-12-19` لكل القيم (`centers.ts:1107`) | تغيير بيانات (تاريخ لكل قيمة) → قرار |

## 6. اللي اتعمل واللي ماتعملش

**اتعمل:** قراءة الملفات أعلاه، وعدّ كل رقم بأمر مذكور، وبناء الجداول من الملفات المحفوظة، وكتابة هذا الملف. **23 ديسمبر:** تنفيذ التصحيحات الخمسة اللي طلبها المراجع — الرقم 18 (§7.2)، الرقم 9 (§7.3)، عدّادات `grep` (§7.4 و§7.5)، ترتيب الأقسام، وجدول التأليف في `scripts/service-centers/README.md` بالأرقام المثبتة من git.

**ماتعملش:** مفيش تعديل على `wp45b-data.ts` ولا `centers.ts` ولا `audit.ts` ولا أي كود أو بيانات · مفيش تعديل على `m2-wp45b-centers-report.md` ولا على تقرير خطوة ١ · التعديل الوحيد بره هذا الملف هو **جدول التأليف في `scripts/service-centers/README.md`** (تصحيح ٣) · مفيش seeder · مفيش كتابة بيانات · مفيش migration · مفيش PR · مفيش دمج · مفيش نشر · مفيش تغيير إعدادات.

## 7. تصحيحات طلبها المراجع — أرقام `7411ebba` وتاريخ الحزمة

القسم ده **إضافة قياس فقط**. مش بيعتبر الـ9 أسماء ولا الـ97 مدينة ولا الشروط الـ12 مقبولة.

### 7.1 أرقام قاعدتي العنوان عند `7411ebba` — مؤكَّدة

| المؤشر | عند `7411ebba` | عند `84b6e876` | الأمر |
| --- | ---: | ---: | --- |
| `A` — العنوان من غير المدينة | **16** | 15 | `jq '[.[\"7411ebba\"][] \| select(.ruleA_address_lacks_city)] \| length' docs/evidence/wp45b-post-merge/address-rules.json` |
| `B` — الاسم العربي من غير المدينة | **16** | 24 | نفس الأمر مع `ruleB_nameAr_lacks_city` |
| التقاطع (A وB معًا) | **4** | 5 | عدّ الصفوف اللي فيهم الحقلان `true` |
| الاتحاد (A أو B) | **28** | 34 | عدّ الصفوف اللي فيهم أي حقل `true` |
| خارج الاتحاد | **72** | 66 | 100 − الاتحاد |

الخمسة أرقام اللي طلبتها عند `7411ebba` (16 · 16 · 4 · 28 · 72) **بتطلع بالظبط** من الملف المحفوظ.

### 7.2 الرقم «18» — مُفسَّر بقاعدة مكتوبة في تقرير خطوة ١

- تقرير خطوة ١ §F، **السطر 181**، بيعرّف قاعدة B بالنص: `nameAr does not contain the Arabic name of city | 18 (16 + 2 rows whose city has no Arabic value) | 26 (24 + the same 2)`. القاعدة **مكتوبة**، والتكوين (16 + 2) **مكتوب**، فالـ18 **مُفسَّر** ومش رقم من غير مصدر.
- اللي بيتكرر من الملف المحفوظ `address-rules.json` هو **16** عند `7411ebba`، لأن الملف ما بيخزّنش `cityAr` لأي صف عند الكوميت ده (100 من 100 فاضي)، فالصفان الزائدان مش قابلين للتحديد من الملف وحده. الـ18 بيتكرر من **نص القاعدة + العدد 2** في التقرير.
- **الحكم: 18 مُفسَّر ومُعرَّف في ملف. إعادة إنتاجه من الملف المحفوظ وحده غير ممكنة، والسبب مذكور فوق — والوقف رقم 5 في §5 اتشال.**

### 7.3 الرقم «9» — رقم مُلائَم، وله قائمة صفوف

- التعريف: «9 صفوف المكان العربي فيها يختلف عن حقل `city`» — من حزمة إصلاح المراجع بتاريخ 19 ديسمبر (المذكورة في `wp45b-post-merge-audit-step-1.md` §F).
- **فيه قائمة صفوف**: §F في تقرير خطوة ١، **السطور 188–201**، جدول «The nine rows under that fitted reading» — تسعة صفوف مسمّاة بالمركز والمدينة والاسم العربي وسبب الإدراج.
- **السطر 186** في نفس التقرير بيقول صريح إنه «**a fitted number, not a reproduced one**»: القراءة اللي بتطلّعه اختِيرت بعد رؤية الهدف، وباستثناءات بديلة تانية بيطلع 11 أو 13.
- **الحكم: 9 رقم مُلائَم (fitted) لا مُعاد إنتاجه، وله قائمة صفوف موثَّقة. الاعتراض على المنهج، مش على غياب القائمة.**

### 7.4 غياب الاسم العربي: 49 عند `7411ebba` مقابل 40 عند `84b6e876`

السبب مُثبَت من الشجرة، مش استنتاج:

```bash
git show 7411ebba:scripts/service-centers/wp45b-data.ts | grep -c 'WP45B_NAME_AR'    # => 0
git show 605bd3f2:scripts/service-centers/wp45b-data.ts | grep -c 'WP45B_NAME_AR'    # => 2  (2602 الخريطة، و2639 WP45B_NAME_AR_REVIEW)
git show 605bd3f2:scripts/service-centers/wp45b-data.ts | grep -cw 'WP45B_NAME_AR'   # => 1  (الخريطة وحدها)
git diff --stat 7411ebba 605bd3f2 -- scripts/service-centers/wp45b-data.ts           # => 230 insertions(+), 3 deletions(-)
```

يعني خريطة الأسماء العربية **ما كانتش موجودة في ملف البيانات عند `7411ebba`**، وأُضيفت في `605bd3f2`؛ والفرق 49 − 40 = **9** هو نفسه عدد الأسماء المسجَّلة اللي اتضافت. الرقم 49 بيتطابق كمان مع اللي في حزمة إصلاح المراجع (19 ديسمبر).

### 7.5 غياب المدينة العربية: 100 من 100 عند `7411ebba` مقابل 3 عند `84b6e876`

السبب نفسه، ومُثبَت بالأمر:

```bash
git show 7411ebba:scripts/service-centers/wp45b-data.ts | grep -c 'WP45B_CITY_AR'    # => 0
git show 605bd3f2:scripts/service-centers/wp45b-data.ts | grep -c 'WP45B_CITY_AR'    # => 3  (4 و53 WP45B_CITY_AR_SOURCES، و2545 الخريطة)
git show 605bd3f2:scripts/service-centers/wp45b-data.ts | grep -cw 'WP45B_CITY_AR'   # => 1  (الخريطة وحدها)
```

خريطة المدن العربية `WP45B_CITY_AR` **ما كانتش موجودة عند `7411ebba`**، فأي عدّ لغياب المدينة عند الكوميت ده بيطلع 100 من 100 لأنه مفيش قيمة أصلًا — مش لأن 100 صف فشلوا في القراءة. القيم الـ97 ظهرت بعد `605bd3f2`.

**حدود التفسير:** إثبات إن الخريطة اتضافت في `605bd3f2` مُثبَت بالأمر فوق. إن كل قيمة من الـ97 اتقرأت فعلًا من الصفحة المذكورة في مصدرها **مش مُثبَت** — الملف بيسجّل المصدر، مش سجل قراءة.

### 7.6 فصل تواريخ: تاريخ الحزمة ≠ وقت جلب القيمة

فيه **ثلاث تواريخ مختلفة** في الشجرة، ومفيش واحدة فيهم «وقت جلب» لكل قيمة عربية:

| التاريخ | إيه هو بالظبط | المصدر |
| --- | --- | --- |
| `2026-12-16` | تاريخ اقتباس الحزمة الأصلية للصفوف الموروثة (`SOURCE_FETCHED_AT`) — ثابت للحزمة، بيتستخدم لما الصف مالهوش `fetchedAt` | `centers.ts:101` و`centers.ts:1041` |
| `2026-12-18` | تاريخ قراءة صفحة الصف للصفوف الـ58 الجديدة (`fetchedAt` على مستوى الصف) | `wp45b-data.ts` (`fetchedAt` في كل صف جديد) |
| `2026-12-19` | تاريخ ثابت لكل القيم العربية (`CITY_AR_FETCHED_AT`) — بيتكتب في `fieldSources.cityAr` و`fieldSources.nameAr` | `centers.ts:1107` · `centers.ts:1069` · `centers.ts:1089` |

**الخلاصة:** التواريخ دي بتوصف الحزمة أو الصف، مش لحظة قراءة الصفحة العربية لكل قيمة. أي طلب لـ«تاريخ سحب لكل قيمة» محتاج بيانات جديدة → **وقفة**.
