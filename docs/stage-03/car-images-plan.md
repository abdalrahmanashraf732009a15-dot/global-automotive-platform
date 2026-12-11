# Car images: options, licences, cost

> **خلاصة عربية:** خطة مقترحة لصور السيارات: ما يحتاجه الموقع، وأربعة خيارات ترخيص وتكلفة، والتوصية، وما هو مستبعد صراحة.

Status: PROPOSED. Nothing here is approved, and no image goes into the site until the owner
confirms an option. Prepared 4 Dec 2026.

## What the site needs

One usable photo per model at minimum (133 variants across 29 models, but a trim usually shares
a body), showing the correct body style, usable commercially, with the licence and the credit
recorded the same way every spec value is recorded today: source URL, retrieval date, evidence.

The site is a commercial product. "Free to look at" is not the test. The test is whether the
licence allows commercial use and whether we can prove it later.

## A. Manufacturer press media

Official studio and location photography from the brand's newsroom. Best quality by far: correct
trim, correct market, consistent lighting.

Licence: editorial use only. Nissan's newsroom terms (checked 4 Dec 2026,
https://global.nissannews.com/en/pages/terms-of-use) say the creative assets are for editorial
use, that use for advertising, marketing, promotions, endorsements or merchandising is
"strictly prohibited" without Nissan's prior written permission, and that Nissan may refuse
permission at its discretion. Permission is requested by email and there is no published
turnaround.

Cost: no licence fee. The cost is the permission process: one written request per brand, an
unknown wait, a real chance of refusal, and a grant that can be narrowed or withdrawn later.

What it takes: a request per manufacturer, the written grant on file, and credit as their terms
require. Until the grant arrives the images cannot be used at all.

## B. Wikimedia Commons, CC BY / CC BY-SA

Licence: set per file, not per site. CC BY requires crediting the author and linking the licence;
CC BY-SA also forces any derivative we publish to carry the same licence, which does not suit a
commercial product. Commons itself warns that the licence metadata is supplied by uploaders and
must be verified per file, and that trade-mark and personality rights apply on top of copyright
(https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia, checked 4 Dec
2026). Hotlinking is explicitly not recommended, so files get downloaded and served by us.

Cost: no fee. The cost is labour and coverage: every file verified and recorded by hand, an
attribution page maintained, and no guarantee that a Gulf-market trim has a free photo at all.

What it takes: roughly 10 to 15 minutes per file to verify, record and credit; 29 model photos is
about 5 to 7 hours of work, plus ongoing upkeep when a photo is replaced.

Risk: amateur quality, few interiors, and gaps exactly where our data is strongest (Saudi and
Egyptian market trims).

## C. Our own renders from the models we already use

We already ship two CC-BY-4.0 Sketchfab models, commercial use allowed with credit: "Generic
passenger car pack" by Comrade1280 and "Generic Coupe Azura" by mk2design (records in
`source-models/*/license.txt`).

Cost: no fee, only render time on our own machines.

What it takes: these are generic shapes, not brand models. A render cannot honestly be labelled
"2024 Toyota Camry", so this gives a neutral illustration per body style (sedan, SUV, pickup,
coupe), not a per-model photo. Brand-accurate models would mean commissioning modelling work,
which is weeks of paid work and raises its own design-rights questions.

## D. Paid stock subscription

Adobe Stock: US$29.99/month for 10 standard assets on the annual plan billed monthly
(https://stock.adobe.com/buy/images, checked 4 Dec 2026). Shutterstock: about $29/month for 10
downloads a month on a 12-month contract. Getty: single images from roughly $175 to $499
depending on size, per a third-party comparison from Feb 2026.

Licence: standard royalty-free, commercial use allowed, no credit required, but editorial-only
images are excluded and a car photo cannot be used to imply the brand endorses us.

Cost: one photo per model, reused across its trims, is 29 downloads, so about three months at
$29.99, roughly $90. One photo per variant would be 133 downloads and more than a year at that
rate.

## Recommendation

Option B for the photos, with Option C as the placeholder wherever B has no acceptable file.

Reasons: it is the only option that is both free and clean for commercial use, which matches the
owner's rule that this project spends nothing. It produces a licence record per image, which is
the same discipline the dataset already uses. C covers the gaps immediately with something honest
and clearly labelled as an illustration.

Cost to start: $0 in fees. About 5 to 7 hours of verification and recording for the 29 models,
plus an attribution page and a per-image licence record in the dataset.

Then, in parallel and at no cost, ask each manufacturer for written permission (Option A). Where a
brand grants it, replace the Commons photo with the official one for that model. Option D stays
open if the owner decides the photo quality is worth about $30 a month.

## What is explicitly not happening

No scraping, no hotlinking, no image copied from a search result, and no image in the site before
the owner confirms.
