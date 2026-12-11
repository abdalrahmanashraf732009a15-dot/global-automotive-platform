# axe and the mobile drawer, measured tonight

> **خلاصة عربية:** قياس axe لكل صفحات AR وEN بصفر مخالفات، وفحص درج القائمة على الجوال: الترتيب، والإغلاق، والانعكاس في العربية.

## axe WCAG 2.2 AA (node apps/web/scripts/axe.mjs, thresholds untouched)
/ar: 0 violations (0 serious/critical), 26 rules passed
/en: 0 violations (0 serious/critical), 26 rules passed
/ar/cars: 0 violations (0 serious/critical), 21 rules passed
/en/cars: 0 violations (0 serious/critical), 21 rules passed
/ar/studio: 0 violations (0 serious/critical), 25 rules passed
/en/studio: 0 violations (0 serious/critical), 25 rules passed

## Mobile drawer (390x844, Playwright)
Opened with a click on <summary>: open in both locales.
Tab order after opening, AR: الكاتالوج > الاستوديو > التعديلات > الجراج > EN — التبديل > الكل
Tab order after opening, EN: Catalog > Studio > Modifications > Garage > ع — Switch to > All
Closes when a link inside it is followed: yes, both locales.
Mirroring: the AR drawer is right-aligned and reads right-to-left; see drawer-ar-mobile-390.png.

Screenshots: cars-ar-desktop-1440.png, cars-en-desktop-1440.png, drawer-ar-mobile-390.png,
drawer-en-mobile-390.png, studio-placeholder-ar-mobile-390.png, studio-placeholder-en-mobile-390.png

These are LOCAL runs against a locally served build. Nothing here is a CI result.
