# Stage 03 recommendations (PROPOSED)

> **خلاصة عربية:** ثماني توصيات مقترحة للمرحلة 03 مرتّبة بالأولوية، من اختبار الأداء على أجهزة حقيقية إلى قرارات المالك المعلّقة.

Re-ranked 2026-12-03 (Stage 02.1): the former items 4 (fonts) and 5 (CI coverage for web, Storybook, axe, Lighthouse) are DONE in Stage 02 and removed. Fonts shipped as Cairo 3.130, Inter 4.001 and Space Grotesk 2.000, self-hosted with OFL-1.1 records; Barlow was dropped after the A/B review. CI now covers all of it.

1. **Real-device 3D test first.** Run `/studio` on one Android phone, one iPhone and one laptop; record fps and load time in `docs/measurements`. Decide go/no-go for 3D on that data.
2. **Decide the 3D source.** Free CC-BY models are generic. Get quotes for licensed or commissioned models per catalogue car, then fix a price per car.
3. **Licensed images.** Add the media upload path with licence record and evidence file, so seed cars can reach content level 2.
4. **Redis rate limit and proxy setting** before running more than one API instance.
5. **Generated database types** to replace hand-typed rows.
6. **Admin console.** Users and Moderation as their own sidebar section, separate from Parts catalog.
7. **GitHub budget.** Set "Stop usage when budget limit is reached" so private-repo Actions can never bill (see report, free-tier section).
8. **Owner decisions needed:** D-02-01 to D-02-06 in `docs/DECISIONS-STAGE-02.md`.
