# 05 — استيراد بيانات السيارات

**مُتحقَّق عند `5499487`، 2026-12-08.** هذا القسم يوثّق الحقيقة، وفيها فرق مهم عن التوقّع.

## 1. الحقيقة أولًا: عالمان منفصلان

| العالم                  | الملفات                             |                              العدد | هل يظهر في الموقع؟                                          |
| ----------------------- | ----------------------------------- | ---------------------------------: | ----------------------------------------------------------- |
| كتالوج العرض            | `packages/db/seed/vehicles.json`    |                       **5 سيارات** | **نعم** — قائمة `/ar/cars` وصفحة التفصيل تقرأ من PostgreSQL |
| مجموعة البيانات الرسمية | `data/vehicles/<make>/<model>.json` | **35 موديلًا / 82 صفًا / 1318 قيمة** | **لا** — تُقرأ وقت البناء لعرض مؤشر الاكتمال فقط             |

**لا يوجد مُستورِد من `data/vehicles` إلى PostgreSQL على `main`.** البحث في `apps/` و`packages/db` على `5499487` لا يجد أي كود يقرأ `data/vehicles` أو `data/export` عدا:

- `apps/web/src/lib/completeness.ts` — يقرأ ملفات الموديلات و`data/schema/fields.json` وقت البناء ليعرض «كم حقلًا يملك هذا الموديل»، ويطابق بالاسم `make | model`.
- اختباراته: `apps/web/scripts/completeness.test.mjs`.

هذا يعني: زيادة صفوف في `data/vehicles` لا تزيد السيارات في الموقع. الموقع يعرض الخمس المزروعة حتى يُدمج مُستورِد ويعمل، والمُستورِد مكتوب على PR #86 ولم يُدمج (القسم 12 والقسم 13 كخطر R17).

## 2. شكل ملف الموديل

```json
{
  "id": "land-cruiser-300",
  "make": "toyota",
  "model": "Land Cruiser 300",
  "market": "Saudi Arabia",
  "publisher": "Toyota Saudi Arabia (toyota.com.sa)",
  "variants": [
    {
      "name": "…",
      "fields": {
        "power_hp": {
          "value": 409,
          "source_url": "https://www.toyota.com.sa/…",
          "retrieved_at": "2026-12-04",
          "evidence": "النص الحرفي المقروء من الصفحة"
        }
      },
      "unavailable": ["…"],
      "not_recorded": ["…"]
    }
  ]
}
```

القواعد الثلاث التي تفرضها الأدوات (وليست تفضيلات):

1. **لا قيمة بلا مصدر:** كل قيمة تحمل `source_url` (https)، `retrieved_at`، و`evidence` (النص الحرفي). `tools/dataset/verify.py` يفشل على أي قيمة ناقصة.
2. **`unavailable` تعني «قُرئت الصفحة ولا تنشر هذا الحقل»**، و`not_recorded` تعني «لم يُقرأ بعد». الحقل الغائب يجب أن يكون في إحدى القائمتين وإلا فشل التحقق.
3. **لا تقديرات ولا تحويلات ولا نسخ من مواقع تجميع أو مدونات.** المصادر مواقع رسمية للعلامة في سوق محدّد، أو موزّع معتمد مذكور باسمه (ALJ للسعودية).

## 3. خط الأنابيب (بالترتيب) وأوامره

| الخطوة               | الأمر                                             | ما تفعله                                                                                                                           | نتيجتها هنا                                                |
| -------------------- | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| 1. جلب الصفحات       | **يدوي** (متصفح/جالب صفحات)                       | لقطات نصية للصفحات الرسمية                                                                                                         | اللقطات **ليست في الريبو**                                 |
| 2. البناء من اللقطات | `python3 tools/dataset/collect.py <snapshot_dir>` | يحوّل اللقطات إلى ملفات `data/vehicles/**` ويتحقق أن نص كل حقل موجود في اللقطة                                                      | لم يُشغَّل هنا (لا لقطات)                                     |
| 3. تحقق الملكية      | `python3 tools/dataset/verify.py`                 | كل قيمة لها مصدر وتاريخ ودليل                                                                                                      | — (مغطّى داخل invariants)                                   |
| 4. تطابق الأساس      | `python3 tools/dataset/validate.py --baseline`    | أعلام التحقق = الأساس المثبَّت                                                                                                       | `flagged 82, matches the committed baseline`               |
| 5. الثوابت           | `python3 tools/dataset/invariants.py`             | كل قيمة لها مصدر، والمجاميع تطابق الأساس                                                                                           | `ok (35 models, 82 rows, 1318 values, 0 without a source)` |
| 6. جودة البيانات     | `python3 tools/dataset/quality.py`                | يرفض التناقضات المُثبتة، ويطبع بنود مراجعة                                                                                          | 0 أخطاء، و3 بنود مراجعة (تعارض أسماء صفوف)                 |
| 7. التصدير           | `python3 tools/dataset/export.py`                 | يكتب `data/export/dataset.json` و`dataset-fields.csv` و`dataset-variants.csv` و`dataset.xlsx` و`coverage.json` و`data/COVERAGE.md` | يغطيه الـCI بفحص انحراف (ما عدا `dataset.xlsx`)            |
| 8. تعداد الصفوف      | `python3 tools/dataset/rowcounts.py --check`      | يعيد حساب السلسلة من الملفات ومن git                                                                                               | `parsed=148 named=139 spec_blocks=91 pre_d3=99 final=82`   |
| 9. إزالة التكرار     | `python3 tools/dataset/dedupe.py --check`         | يتأكد أن الدمج المعلن مطابق للشجرة                                                                                                 | `merges: 17, refused: 0, models changed: 9, rows now: 76`  |
| 10. اختبارات سالبة   | `python3 tools/dataset/test_rowcounts.py`         | يتأكد أن البوابات تفشل عند الانحراف                                                                                                | `3/3 negative-test cases passed`                           |

> أرقام السلسلة (148 → 139 → 91 → 99 → 82) تخص **الصفوف**، ورقم `76` في `dedupe` يعدّ الصفوف بعد دمج كتل المواصفات المتطابقة بمنطق آخر. الاثنان يعملان معًا كما صُمّما، لكن أي قارئ يخلط بينهما سيكتب رقمًا خطأ. تسمية وظيفة الـCI لا تزال تقول «142 -> 133 -> 93 -> 76» وهي أرقام مرحلة سابقة (القسم 13، R14).

## 4. كيف تضيف موديلًا جديدًا (خطوات قابلة للتنفيذ)

1. اجلب صفحة المواصفات الرسمية للسوق المطلوب، واحفظ نصها في ملف لقطة `<key>.txt`.
2. اكتب محلّلًا (أو أعد استخدام محلّل موجود في `tools/dataset/` مثل `toyota_sa.py`, `nissan.py`, `mitsubishi.py`, `mg.py`, `chery.py`, `lexus.py`, `manual.py`) وسجّل الصفحة في `collect.py` عبر `add(key, make, id, name, market, publisher, url, parser)`.
3. **حدّث `RETRIEVED_AT` في `tools/dataset/common.py`** — القيمة الحالية `2026-12-04`؛ لو نسيتها ستُسجَّل القيم الجديدة بتاريخ قديم.
4. `python3 tools/dataset/collect.py <snapshot_dir>` ثم `verify.py` ثم `validate.py --baseline` (سيتغيّر الأساس، وهذا متوقّع: راجع الفرق واعتمده في نفس الـPR).
5. `python3 tools/dataset/invariants.py && python3 tools/dataset/quality.py && python3 tools/dataset/export.py`.
6. `python3 tools/dataset/rowcounts.py --check && python3 tools/dataset/dedupe.py --check` — لو انحرفت السلسلة فالـCI سيفشل، فحدّث `data/ROW-COUNT-STAGES.json` بنفس التغيير.
7. حدّث تقرير الأسعار والسنة: `python3 tools/dataset/price_provenance.py` و`python3 tools/dataset/model_year.py` (الثاني **يكتب أيضًا داخل ملفات الموديلات**، فشغّله فقط بعد تحديث ملف حالة السنة).
8. شغّل بوابات الويب: `pnpm --filter @gap/web test:unit` و`pnpm check:bidi` إن لمست رسائل، ثم افتح PR.

## 5. الفجوات الحقيقية في هذا القسم

1. **المُستورِد مكتوب على فرع آخر ولم يُدمج.** على PR #86 (`feat/vehicle-data-search`، رأسه `f238900`) يوجد `packages/db/src/dataset/import.ts` (835 سطرًا) مع `row-plan.ts` و`batch.ts` و`make-batch.ts` واختباراتهما، وترحيلات `0006`–`0016`، وفحص CI اسمه `tools/ci/check-imported-catalogue.mjs`، وسكربتات `import-dataset` و`test:dataset-import` و`test:row-identity` في `packages/db/package.json`. التزام الإضافة هو `48bfe93` «feat(db): import the curated dataset into postgres». **على `main` لا يوجد أي من هذا**، فالموقع يعرض الخمس المزروعة فقط. أي قارئ يظن أن المُستورِد غير مكتوب أصلًا يخطئ، وأي قارئ يظن أنه على `main` يخطئ أكثر.
2. **اللقطات النصية غير محفوظة في الريبو**، فإعادة توليد الملفات من الصفر تحتاج جلب الصفحات من جديد. الأدوات تتحقق من الملفات المُلتزَمة، لا من الصفحات.
3. **الجلب يدوي**؛ لا سكربت جلب ولا جدولة.
4. **`PRICES.md` و`MODEL-YEAR.md` يغطيان 29 موديلًا** بينما الشجرة فيها 35 (audi وbmw وmercedes-benz أُضيفت بعد توليدهما)، ولا فحص انحراف في الـCI يغطيهما (القسم 06).
5. **3 تعارضات أسماء صفوف** يطبعها `quality.py` كبنود مراجعة (toyota: land-cruiser-70-pickup، land-cruiser-prado، rav4): صفوف مختلفة تتشارك نفس `make/model/market/variant`، والتصدير لا يحمل row id، فأي مستهلك يعتمد على الاسم سيدمجها. لم تُصلَح هنا (خارج نطاق الوثائق).
