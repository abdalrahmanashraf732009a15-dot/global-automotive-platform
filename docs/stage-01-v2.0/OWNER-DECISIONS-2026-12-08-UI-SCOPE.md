# Owner decisions, 2026-12-08: product name and first-launch UI scope

Source: owner message on WhatsApp, 2026-12-08 10:20 Cairo (decisions 1 to 5).

1. Product name is **VISION**, not YOUR CAR. Repository name is unchanged.
2. Interface Arabic is clear modern standard Arabic, not colloquial.
3. **Comparison and garage are deferred to a stage after the first launch.** Their absence is not a defect in the first-launch scope, and the first-launch acceptance criteria are amended to say so. No link, button or marketing text may suggest either works now.
4. The home page shows only what exists. A block for something not built may appear only with a clear "coming soon" label and no button or link.
5. Images with no documented licence or written commercial permission are replaced by placeholders (see `docs/licenses/IMAGE-LOG.md`).

Amended first-launch acceptance (replaces any earlier line that required a garage or comparison):

- Home page: hero, catalog, studio (demo) and a "coming soon" modifications block. No garage section, no comparison promise.
- Navigation: home, catalog, studio. No link to an unbuilt feature.
- No image on the site without a recorded written permission.

Not changed: the API build-comparison endpoint and the `/studio/compare` route stay in code. Nothing links to them.
