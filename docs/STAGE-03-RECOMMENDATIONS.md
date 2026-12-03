# Stage 03 recommendations (PROPOSED)

1. **Real-device 3D test first.** Run `/studio` on one Android phone, one iPhone and one laptop; record fps and load time in `docs/measurements`. Decide go/no-go for 3D on that data.
2. **Decide the 3D source.** Free CC-BY models are generic. Get quotes for licensed or commissioned models per catalogue car, then fix a price per car.
3. **Licensed images.** Add the media upload path with licence record and evidence file, so seed cars can reach content level 2.
4. **Fonts.** Self-host Barlow Condensed, Inter and Cairo with licence records.
5. **Move CI to cover web, Storybook and axe;** add Lighthouse CI with fixed thresholds.
6. **Redis rate limit and proxy setting** before running more than one API instance.
7. **Generated database types** to replace hand-typed rows.
8. **Admin console.** Users and Moderation as their own sidebar section, separate from Parts catalog.
9. **GitHub budget.** Set "Stop usage when budget limit is reached" so private-repo Actions can never bill (see report, free-tier section).
10. **Owner decisions needed:** D-02-01 to D-02-06 in `docs/DECISIONS-STAGE-02.md`.
