# Catalogue batch 13: alignment and data model

Working evidence for the owner's 19 Dec batch (200 entries from the 520-generation list).
Nothing in this directory is served by the site.

## What the batch is

- 355 files arrived in three zips. 187 are car images, 168 are not (desktop screenshots,
  phone screenshots, personal photos, console captures). The non-car files are not used here.
- 187 car images collapse to 170 distinct model+generation groups.
- Arrival order is the primary key: sorting the images by their original modification time
  walks the 520 list in its own make order (Alfa Romeo, Aston Martin, Audi, BMW, Bugatti,
  BYD, Cadillac, Chevrolet, Chrysler, Citroen, Dacia, Daihatsu, Dodge, Ferrari, Fiat, Ford,
  Geely, Genesis, GMC, Haval, Honda, Hyundai).

## Alignment

`alignment.json` is the result of a per-make monotonic alignment (Needleman-Wunsch) between
the images in mtime order and the list entries of the same make, scored on model-name
similarity. It records, for every image, the list entry it lands on; the entries that got no
image (gaps); and the images that show a car with no line in the 520 list.

Counts: 90 of entries 1-200 carry a photo, 16 images land on entries beyond 200, 81 images
show cars absent from the 520.

## Data model for the records

The owner's rule of 19 Dec 18:28: a generation record owns its photos, a model year owns its
specs.

- one record per generation (make, model, generation code, production year range);
- one spec set per model year under it, each sourced separately, never inherited from a
  neighbouring year;
- a year whose specs cannot be sourced is reported by name, not filled;
- `photo_state` is explicit: `owner-render-pending-provenance` (the owner's own images, not
  registered until he answers the provenance question), `awaiting-owner-photo` (no image
  exists yet, he will supply it), or `licensed` (only where a licence is recorded in
  `image-display.json`).

No photo is registered by this batch.

## Files

- `plan-520.json` - the 520-generation list as parsed (n, make, model, years, 3D star).
- `image-mtime-order.json` - the 187 car images in arrival order with their identification.
- `entry-model-map.json` - the 200 entries and the spec source page chosen for each.
- `alignment.json` - the alignment result described above.
