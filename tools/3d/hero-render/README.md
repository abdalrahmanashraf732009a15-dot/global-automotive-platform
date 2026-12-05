# Hero render

Regenerates `apps/web/public/models/hero-coupe.webp`, the home hero image.

The car is our own asset: "Generic Coupe Azura" by mk2design, CC-BY-4.0, recorded
in `docs/licenses/3d-models.json` with the modification history. The lighting rig
is the studio HDRI that already ships in `apps/web/public/hdri`. Nothing here is
photography and nothing is stock: if the attribution line is not on the page, the
image cannot ship.

What makes the car read against the near-black stage is not the key light, it is
the white rim spot from behind plus the warm floor falloff. Remove either and the
car becomes a silhouette.

Run it:

```sh
cd tools/3d/hero-render
python3 -m http.server 8099 --bind 127.0.0.1 &
node render.mjs          # writes /downloads/hero-coupe.png at 1440x810
```

Then re-encode to WebP at quality 86 and replace
`apps/web/public/models/hero-coupe.webp`.

The body colour is re-tinted to a dark graphite in the scene (`#1a1d22`, metalness
0.92) because the asset ships a bright paint; wheels, glass and lamps keep the
materials they came with. That is a modification of a CC-BY asset, so it belongs
in the attribution record.
