# 3D quality versions: Low / Medium / High (P8b)

> **خلاصة عربية:** مستويات جودة الموديل Low/Medium/High بعد إعادة التسمية، وقياسات المثلثات وحجم الملف والنسيج لكل موديل.

The three quality versions are named Low / Medium / High everywhere (files and
studio UI). They were previously called LOD 2 / LOD 1 / LOD 0. Mapping:
High = former LOD 0, Medium = former LOD 1, Low = former LOD 2.
The studio "detail level" select shows High / Medium / Low (Arabic: عالية /
متوسطة / منخفضة), Auto picks from the quality profile as before.

MEASURED with gltf-transform inspect on the shipped files (2026-12-03, this repo):

| model.version | triangles | file size | texture sizes        | texture bytes | materials |
| ------------- | --------- | --------- | -------------------- | ------------- | --------- |
| coupe.high    | 36,178    | 2005 KB   | 2048x2048            | 1166 KB       | 11        |
| coupe.medium  | 13,237    | 776 KB    | 1024x1024            | 354 KB        | 11        |
| coupe.low     | 5,450     | 352 KB    | 512x512              | 109 KB        | 11        |
| suv.high      | 7,951     | 551 KB    | 1024x1024, 2048x2048 | 333 KB        | 4         |
| suv.medium    | 2,922     | 360 KB    | 1024x1024            | 248 KB        | 4         |
| suv.low       | 2,086     | 172 KB    | 512x512              | 84 KB         | 4         |
| wheel-aero    | 1,472     | 44 KB     | none                 | 0 KB          | 2         |
| wheel-spoke   | 1,820     | 50 KB     | none                 | 0 KB          | 2         |

Notes:

- coupe.high renderVertexCount is 108,534 (vertex-shader workload); the table
  lists unique triangles after indexing.
- Full inspect output for every file: docs/measurements/ktx2/gltf-inspect-webp.txt.
