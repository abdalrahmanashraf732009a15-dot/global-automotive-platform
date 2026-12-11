# VISION Phase A — identity, design system, footer, UI states

> **خلاصة عربية:** ما تغيّر في المرحلة A: الرموز التصميمية، وتوحيد الاسم VISION، والتذييل الواحد، وحالات التحميل والخطأ، والصفحات المعلوماتية، وبوابات التباين.

Branch `feat/vision-phase-a`, from `main` at `5499487`. Nothing merged, nothing deployed.

## What changed

| Area                   | Where                                                                                                                                 | What                                                                                                                                                                                                                  |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Design tokens          | `packages/ui/src/tokens.css`                                                                                                          | The single source of every colour, radius, shadow, space and type step. Old token names (`--gap-asphalt`, `--gap-blue`, …) are aliases of the new values, so nothing renders a previous palette through a stale name. |
| Site stylesheet        | `apps/web/src/app/globals.css`                                                                                                        | Rewritten to compose tokens only. No page declares a colour of its own.                                                                                                                                               |
| Name                   | layout metadata, Open Graph, header, footer, messages                                                                                 | `VISION` everywhere a name is published. `YOURCAR` and `WERKS` are gone from the UI, titles and metadata.                                                                                                             |
| Footer                 | `apps/web/src/components/SiteFooter.tsx`                                                                                              | One footer on every public route: brand, Explore, Platform, Legal, language selection, copyright. Every link resolves to a real route.                                                                                |
| UI states              | `StateBlock.tsx`, `OfflineNotice.tsx`, `[locale]/loading.tsx`, `[locale]/error.tsx`, `[locale]/not-found.tsx`, `app/global-error.tsx` | Loading, empty, error, no results, no internet and data unavailable. A failed route can no longer paint a white page.                                                                                                 |
| Information pages      | `[locale]/{about,services,contact,privacy,terms}`                                                                                     | Real, minimal, accurate pages so the footer links exist. Services shows an honest "no workshop data yet" state.                                                                                                       |
| Hero and section tiles | `[locale]/page.tsx`                                                                                                                   | No real car photography: the hero holds the drawn car art, and the five section tiles are token-painted cards.                                                                                                        |
| Gates                  | `scripts/check-contrast.mjs`, `scripts/axe.mjs`, `scripts/layout-bounds.mjs`                                                          | A contrast gate that recomputes every pairing; axe and layout-bounds now cover the new public routes.                                                                                                                 |

## Contrast — measured values

Recomputed by `pnpm check:contrast` (25 pairings, all pass):

| Use                           | Token                                 | Ratio                               |
| ----------------------------- | ------------------------------------- | ----------------------------------- |
| Body text on page / card      | `--gap-fg` #0B1B33                    | 15.49:1 / 17.23:1                   |
| Secondary text on page / card | `--gap-fg-dim` #5B6472                | 5.38:1 / 5.98:1                     |
| Primary button label          | white on `--gap-accent` #1D6BFB       | 4.62:1                              |
| Blue text and links           | `--gap-accent-text` #1A5FD8           | 5.14:1 on the page, 5.72:1 on white |
| Blue text on a tinted surface | #1A5FD8 on #E4ECFC                    | 4.82:1                              |
| Control border                | `--gap-line-strong` #7E8CA3           | 3.06:1 / 3.41:1                     |
| Focus ring                    | `--gap-focus` #1552C4                 | 6.22:1                              |
| Studio stage text             | `--gap-fg-inverse` #EAF0FA on #0B1526 | 15.96:1                             |

Replaced, for the record: `#8C9299` on white measured 3.14:1 and `#1D6BFB` on `#F0F3F8` measured 4.15:1. The owner's brand blue stays exactly `#1D6BFB` where it is a fill; as text it moves two steps deeper to `#1A5FD8`, the same hue.

## Not done in Phase A (by scope)

- Issues 7–13 (workshop, dealer, market, review and catalogue data structures) are Phase B.
- Removing the checkout entry from the studio UI, the accounts/community exclusion and the "unready page" links are Phase C. The studio's cost/checkout panel was not touched here.
- Arabic copy is still the Egyptian register in places; moving all UI text to Modern Standard Arabic is the in-flight content change, not a design token.
- Real car photography: the home page no longer uses it. The `public/images/hero/*` and `public/images/sections/*` files are still in the repository; deleting them belongs with the licence record update.
