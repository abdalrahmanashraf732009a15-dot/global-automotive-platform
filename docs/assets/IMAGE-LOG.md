# Home page image log

Status as of 2026-12-06, branch feat/ui-06-visual-identity. The machine-readable record is `docs/licenses/images.json`; the licence gate (`pnpm check:licenses`) reads it.

Rights basis: the project owner's own statement in chat on 2026-12-06 that he made the hero image and the mockup the card pictures are cut from. This is not independently verified. No third-party licence is claimed. Status is OWNER STATEMENT, NEEDS VERIFICATION before any public or commercial launch. Presence in the repo is not proof of rights.

| File                                   | Type | Size (px) | Bytes   | Used by                             | Rights status                       |
| -------------------------------------- | ---- | --------- | ------- | ----------------------------------- | ----------------------------------- |
| public/images/hero/hero-desktop.jpg    | JPEG | 1600x674  | 263,562 | home page `<img>` fallback          | OWNER STATEMENT, NEEDS VERIFICATION |
| public/images/hero/hero-desktop.webp   | WebP | 1600x674  | 151,838 | home page `<picture>` source        | same                                |
| public/images/hero/hero-desktop.avif   | AVIF | 1600x674  | 80,809  | home page `<picture>` source        | same                                |
| public/images/hero/hero-mobile.webp    | WebP | 700x674   | 71,998  | `<picture>` source, max-width 900px | same                                |
| public/images/hero/hero-mobile.avif    | AVIF | 700x674   | 37,736  | `<picture>` source, max-width 900px | same                                |
| public/images/sections/exterior.jpg    | JPEG | 506x196   | 17,272  | section card 1                      | same                                |
| public/images/sections/performance.jpg | JPEG | 506x196   | 24,243  | section card 2                      | same                                |
| public/images/sections/exhaust.jpg     | JPEG | 506x196   | 15,121  | section card 3                      | same                                |
| public/images/sections/tyres.jpg       | JPEG | 506x196   | 15,666  | section card 4                      | same                                |
| public/images/sections/wash.jpg        | JPEG | 506x196   | 17,282  | section card 5                      | same                                |

Open items: brand marks visible in the images have not been reviewed (UNKNOWN). The card pictures are 2x upscales of a 253x98 crop and are soft on 2x and 3x screens. There is no hero-mobile.jpg: a browser with neither AVIF nor WebP gets the desktop JPEG on mobile.
