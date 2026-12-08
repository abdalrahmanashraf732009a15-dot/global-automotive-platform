# Images removed from the published preview

Owner's order, 2026-12-08: no AI-generated car illustration and no CC BY-SA
image stays in the published version. These files are kept here for review and
for the record. Nothing in this directory is served by the site: it sits outside
`apps/web/public`, which is the only directory the build publishes.

To put any of these back, `git mv` it to the path it came from and restore the
code reference listed against it. Do not publish a CC BY-SA file without a
credit line and a link to its licence.

## CC BY-SA (all withdrawn)

| file | licence | author | source |
|---|---|---|---|
| catalog/crv-card.jpg, crv-card.webp, crv-2x.jpg, crv-2x.webp | CC BY-SA 3.0 | Mr.choppers | https://commons.wikimedia.org/wiki/File:2023_Honda_CR-V_EX_AWD_in_Lunar_Silver_Metallic,_front_quarter.jpg |
| cars/toyota-hilux-double-cab.jpg, .webp | CC BY-SA 4.0 | Haysnawri10 | Wikimedia Commons, 2026 Toyota Hilux 2.8G Double Cab 4x4 |
| cars/toyota-hilux-single-cab.jpg, .webp | CC BY-SA 4.0 | Chanokchon | Wikimedia Commons, 2025 Toyota Hilux Travo Single-Cab 2.8 4TREX |
| cars/mercedes-benz-c-class.jpg, .webp | CC BY-SA 4.0 | Chanokchon | Wikimedia Commons, 2026 Mercedes-Benz C-Class C220d AMG Line Night Edition |
| cars/mercedes-benz-gle.jpg, .webp | CC BY-SA 3.0 DE | M 93 | Wikimedia Commons, Mercedes-Benz GLE AMG Line (V 167, facelift) |
| cars/toyota-land-cruiser-70-pickup.jpg, .webp | CC BY-SA 4.0 | Ethan Llamas | Wikimedia Commons, Toyota Land Cruiser GDJ79 FL4 2.8 LX Double Cab |

Six photographs, fourteen files (each has a jpg and a webp). Code that referenced
them: `apps/web/src/lib/catalogue.ts` (MODEL_PHOTOS and the single-cab branch),
`apps/web/public/images/cars/manifest.json` (honda-cr-v), `apps/web/src/lib/photo-meta.ts`
(the two crv entries), and `apps/web/src/app/[locale]/modifications/page.tsx` (the stage credit).

## Generated, not licensed

| file | what it was |
|---|---|
| generated/nissan-patrol-1600.webp, nissan-patrol-800.webp | an illustration of a 2026 Nissan Patrol Y63 generated with an image model, shipped on the Patrol card and car page |

Code that referenced it: `apps/web/src/lib/generated-images.ts` (GENERATED_IMAGES).

The full licence record for every one of these is `docs/licenses/images.json`,
matched by file path; the records now carry a `removedFromPublic` note and the
new path.
