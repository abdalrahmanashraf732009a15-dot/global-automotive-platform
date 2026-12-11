# Adding a photograph for a car that arrives without one

> **خلاصة عربية:** خطوات توليد صورة توضيحية لسيارة وصلت بلا صورة: قراءة بيانات السيارة، وأمر أداة الصور، وشكل الطلب المرسل لها، وأين تُسجَّل الصورة.

The site holds no licensed manufacturer photography. Every car picture is an
illustrative render generated in one studio style, and the page says so where the
pictures appear.

## Steps

1. Read the car's record and note its make, model, model year and body style.
   The picture has to match the car the catalogue actually lists.
2. Generate with the image tool, one image per car:

   ```
   tools image create --aspect-ratio 16:9 --image-size 2K --model-mode smart \
     --output-filename car.png --prompt-file /tmp/prompt.txt
   ```

3. Use this prompt shape, filling in the model and its real details:

   > Photorealistic studio photograph of a `<year> <make> <model> <generation>`
   > `<body style>` in `<colour>`. Front three-quarter view from the driver's
   > side, camera at headlight height, whole car in frame. Soft large-softbox
   > studio lighting, dark charcoal-to-black gradient background, dark polished
   > floor with a faint reflection. Accurate details: `<doors, grille, wing,
wheels>`. No text, no lettering, no number plate, no watermark, no people, no
   > exaggerated shadows. The badge area is a plain smooth surface with no legible
   > emblem.

   The badge instruction matters: a generated emblem comes out mangled, and a
   mangled marque badge is worse than a plain panel.

4. Inspect the result before using it: door count, body silhouette, grille,
   wheel count, no duplicated parts, no text anywhere. Generate two or three
   candidates from the same prompt and keep the one whose front end reads as the
   actual model, then delete the rest. Regenerate rather than ship a visible
   defect.
5. Deliver it as a 1400x788 JPEG at about 115 KB, saved as
   `apps/web/public/images/vehicles/ai/<make>-<model>-<year>-<first 8 of the vehicle id>.jpg`.
   The generator returns a 2 MB PNG; a card should load a photograph, not a 2 MB
   file, so it is resized once and saved as JPEG quality 82 with no visible loss
   at the sizes the site draws.
6. Add its entry to `apps/web/public/images/vehicles/ai/manifest.json` (vehicle
   id, file, prompt, size) and to `PHOTOS` in `apps/web/src/lib/vehicle-photos.ts`
   with a plain `alt` describing the car.
7. Crop check: cards render at 16:10 and the images are 16:9, so `object-fit:
cover` trims about 5% from each side. If that cuts the nose, a wheel or a rear
   wing, set `objectPosition` for that image.
8. Run `pnpm typecheck`, `pnpm lint`, the production build and
   `node apps/web/scripts/axe.mjs`.
