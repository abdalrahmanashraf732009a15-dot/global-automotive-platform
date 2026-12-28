# ملحق: أسماء حقول مقياس الاكتمال (34)

**الغرض:** هذا الملحق يثبّت **أسماء** الحقول التي يقيس عليها مقياس الاكتمال، منسوخة حرفيًا وبالترتيب من `data/schema/fields.json` على الكوميت `c8b796bf3b767246a2dfd2b614fa3f6e17bcad9f`.

**ما هو:** قائمة أسماء فقط — 34 اسمًا، بترتيبها في الملف.

**ما ليس هو:** لا تعريف لقاعدة حساب، ولا شرط بسط أو مقام، ولا استبعاد، ولا تعديل على `data/schema/fields.json` أو `apps/web/src/lib/completeness.ts` أو البادج أو أي بيانات. التعريفات بند منفصل لم يُعتمد بعد.

**المصدر الوحيد:** `data/schema/fields.json` هو القائمة الوحيدة في الكود؛ `completeness.ts` لا يحمل قائمة مكتوبة بيد، بل يقرأ هذا الملف وقت التشغيل ويستخدم `len(fields)` كمقام.

|   # | الحقل                       |
| --: | --------------------------- |
|   1 | `body_style`                |
|   2 | `fuel_type`                 |
|   3 | `electrification`           |
|   4 | `displacement_l`            |
|   5 | `displacement_cc`           |
|   6 | `cylinders`                 |
|   7 | `engine_description`        |
|   8 | `power_hp`                  |
|   9 | `power_basis`               |
|  10 | `power_ps`                  |
|  11 | `torque_nm`                 |
|  12 | `torque_basis`              |
|  13 | `torque_front_nm`           |
|  14 | `torque_rear_nm`            |
|  15 | `transmission`              |
|  16 | `transmission_code`         |
|  17 | `drivetrain`                |
|  18 | `drivetrain_code`           |
|  19 | `length_mm`                 |
|  20 | `width_body_mm`             |
|  21 | `width_with_mirrors_mm`     |
|  22 | `height_mm`                 |
|  23 | `wheelbase_mm`              |
|  24 | `fuel_tank_l`               |
|  25 | `seats`                     |
|  26 | `fuel_consumption_km_per_l` |
|  27 | `kerb_weight_kg`            |
|  28 | `boot_capacity_l`           |
|  29 | `acceleration_0_100_kph_s`  |
|  30 | `top_speed_kph`             |
|  31 | `model_year`                |
|  32 | `price_min`                 |
|  33 | `price_max`                 |
|  34 | `price_currency`            |
