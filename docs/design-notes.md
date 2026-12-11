# Design notes (Stage 02)

> **خلاصة عربية:** ملاحظات تصميم المرحلة 02: الموكابات اتجاه فقط، ومسار الحساب والإدارة لمرحلة لاحقة، والخطوط والألوان، وتغيير لون الزر، وقواعد RTL.

Mockups (screens 01-12 and images 13-21) are design direction only. Cars in them are placeholders. Screens 07-12 (parts, garage, community, compare, admin) are outside Stage 02 and are not built.

## Admin console (later stage)

Users and Moderation get their own sidebar section, separate from Parts catalog. Reason, from the owner: people management and content moderation are different jobs from catalogue editing. Nothing is built for this in Stage 02. The `roles` table already has `user`, `moderator` and `admin`.

## Tokens and fonts

Colours come from Stage 01 `color_palette.json`; they are in `packages/ui/src/tokens.css`. Fonts from Stage 01: Barlow Condensed (display), Inter (UI), Cairo (Arabic). The CSS names them but the font files are not bundled yet (no font licence record added), so browsers fall back to system fonts. PROPOSED for Stage 03: self-host the three OFL fonts with licence records.

## Changed from Stage 01

Primary button background is `#1F57E0` (Stage 01 "blue-hover") instead of `#2F6BFF`. White text on `#2F6BFF` measured 4.49:1 by axe-core, below the 4.5:1 AA minimum.

## RTL

Arabic is the default locale (`/ar`), `dir="rtl"`. Numbers, car names and links to source documents are forced `dir="ltr"` so they read correctly inside Arabic text. Layout uses logical CSS properties.
