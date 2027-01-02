#!/usr/bin/env python3
"""Write the 840 px derivatives the pages actually serve.

Why these exist: Lighthouse measured the car gallery's LCP image at 119,769
bytes rendered about 420 px wide, and the studio stage at 196,270 bytes
rendered 420x315. Both were the LCP element on a simulated mobile link, and
the transfer - not discovery - was what kept them at 2.9-3.3 s against a
2,500 ms budget.

The owner's rule forbids converting pictures to AVIF/WebP, so next/image with
a modern format is out; every derivative keeps its source format (JPEG stays
JPEG, the owner's WebP batches stay WebP). The originals stay in the
repository untouched; these derivatives are written beside them under `840/`
and the resolvers point at them. Nothing is re-encoded on the way out at
request time.

Usage: python3 tools/images/make-840.py   (needs Pillow)
Writes:
  apps/web/public/cars/{840,1680}/<name>.{jpg,webp} (max width 840 and 1680)
  apps/web/public/images/vehicles/ai/{840,1680}/<name>.jpg
  apps/web/public/models/stage-hero-840.webp       (840x630, same format)
"""
from pathlib import Path

from PIL import Image

# Two steps for the photographs: 840 covers a phone at 2x in a 420 px slot, 1680
# covers the same slot at 2x on a wide layout (the gallery is about 880 px at its
# widest). The page offers both through srcset so a large, high-density screen is
# not shown a softer picture than the source can give it.
WIDTHS = (840, 1680)
# The larger step tolerates a little more quantisation: at 1680 px the artefacts are
# below what a screen shows, and it is the step a phone at 2.6x density picks.
JPEG_QUALITY = {840: 78, 1680: 72}
WEBP_QUALITY = 80

ROOT = Path(__file__).resolve().parents[2] / "apps" / "web" / "public"
PHOTO_DIRS = [ROOT / "cars", ROOT / "images" / "vehicles" / "ai"]
PHOTO_SUFFIXES = {".jpg", ".jpeg", ".webp"}


def shrink(src: Path, dst: Path, quality: int, width: int) -> tuple[int, int]:
    im = Image.open(src)
    dst.parent.mkdir(parents=True, exist_ok=True)
    if im.width <= width:
        # Already at or under this step: it is still re-encoded, because the source
        # was written for print-grade detail (about 210 kB each) and a 1680 px step
        # that ships the source's own bytes would add 13 MB to the repository to save
        # nothing. Same format, same pixels, fewer bytes.
        width = im.width
    height = round(im.height * width / im.width)
    out = im.convert("RGB") if im.format in {"JPEG", "WEBP"} else im
    out = out.resize((width, height), Image.LANCZOS)
    dst.parent.mkdir(parents=True, exist_ok=True)
    if dst.suffix == ".webp":
        out.save(dst, "WEBP", quality=quality, method=6)
    else:
        out.save(dst, "JPEG", quality=quality, optimize=True, progressive=True)
    return out.size


def main() -> None:
    for directory in PHOTO_DIRS:
        for src in sorted(directory.iterdir()):
            if src.is_dir() or src.suffix.lower() not in PHOTO_SUFFIXES:
                continue
            for width in WIDTHS:
                dst = directory / str(width) / src.name
                quality = WEBP_QUALITY if src.suffix.lower() == ".webp" else JPEG_QUALITY[width]
                size = shrink(src, dst, quality, width)
                print(f"{dst.relative_to(ROOT)} {size} {dst.stat().st_size // 1024} kB")
    hero = ROOT / "models" / "stage-hero.webp"
    if hero.exists():
        dst = ROOT / "models" / "stage-hero-840.webp"
        size = shrink(hero, dst, WEBP_QUALITY, 840)
        print(f"{dst.relative_to(ROOT)} {size} {dst.stat().st_size // 1024} kB")


if __name__ == "__main__":
    main()
