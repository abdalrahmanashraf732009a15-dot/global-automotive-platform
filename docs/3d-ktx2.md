# KTX2 decision (Stage 03, J6) - MEASURED, rejected for now

> **خلاصة عربية:** قرار KTX2 في المرحلة 03: قياس فعلي على الموديلات المشحونة أثبت أن KTX2 أكبر من WebP المستخدم الآن، فتم رفضه مؤقتًا مع السبب.

The Stage 02 spike marked KTX2 textures PROPOSED for Stage 03. toktx
(KTX-Software v4.3.2, Apache-2.0) installs free and works here, so it was
tested for real on the shipped models.

Measured on `coupe.high.glb` (the largest model):

| Pipeline                                                                | File size |
| ----------------------------------------------------------------------- | --------- |
| Current (WebP textures + meshopt)                                       | 2.05 MB   |
| KTX2 ETC1S colour + UASTC normals, with mipmaps                         | 2.44 MB   |
| PNG intermediate required by toktx (sources are WebP; toktx skips WebP) | 11.33 MB  |

Why it loses here:

1. toktx cannot read WebP, so textures must round-trip through PNG first.
2. ETC1S/UASTC bitstreams are roughly 4-8 bits per pixel before
   supercompression; at these small budgets (1.14 MB of textures total in
   coupe.high) WebP is simply smaller on the wire.
3. KTX2's real win is GPU memory (textures stay compressed in VRAM). With
   1.14 MB of textures, VRAM pressure is not the bottleneck; transfer size is
   the metric the spike optimised for.

Conclusion: keep WebP + meshopt. Revisit KTX2 only if real-car models arrive
with much larger texture sets (several MB), where VRAM matters more than
transfer size. The verifier (tools/3d/verify-lods.mjs) keeps the WebP budgets.
