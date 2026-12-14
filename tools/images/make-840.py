#!/usr/bin/env python3
"""Write the 840 px derivatives the pages actually serve.

Why these exist: Lighthouse measured the car gallery's LCP image at 119,769
bytes rendered about 420 px wide, and the studio stage at 196,270 bytes
rendered 420x315. Both were the LCP element on a simulated mobile link, and
the transfer - not discovery - was what kept them at 2.9-3.3 s against a
2,500 ms budget.

The owner's rule forbids converting pictures to AVIF/WebP, so next/image with
a modern format is out; the source format stays JPEG. The originals stay in the
repository untouched; these derivatives are written beside them under `840/`
and the resolvers point at them. Nothing is re-encoded on the way out at
request time.

Usage: python3 tools/images/make-840.py   (needs Pillow)
Writes:
  apps/web/public/cars/840/<name>.jpg              (max width 840)
  apps/web/public/images/vehicles/ai/840/<name>.jpg
  apps/web/public/models/stage-hero-840.webp       (840x630, same format)
"""
from pathlib import Path

from PIL import Image

WIDTH = 840
JPEG_QUALITY = 78
WEBP_QUALITY = 80

ROOT = Path(__file__).resolve().parents[2] / "apps" / "web" / "public"
JPEG_DIRS = [ROOT / "cars", ROOT / "images" / "vehicles" / "ai"]


def shrink(src: Path, dst: Path, quality: int) -> tuple[int, int]:
    im = Image.open(src)
    if im.width <= WIDTH:
        return im.size
    height = round(im.height * WIDTH / im.width)
    out = im.convert("RGB") if im.format == "JPEG" else im
    out = out.resize((WIDTH, height), Image.LANCZOS)
    dst.parent.mkdir(parents=True, exist_ok=True)
    if dst.suffix == ".webp":
        out.save(dst, "WEBP", quality=quality, method=6)
    else:
        out.save(dst, "JPEG", quality=quality, optimize=True, progressive=True)
    return out.size


def main() -> None:
    for directory in JPEG_DIRS:
        for src in sorted(directory.iterdir()):
            if src.is_dir() or src.suffix.lower() not in {".jpg", ".jpeg"}:
                continue
            dst = directory / "840" / src.name
            size = shrink(src, dst, JPEG_QUALITY)
            print(f"{dst.relative_to(ROOT)} {size} {dst.stat().st_size // 1024} kB")
    hero = ROOT / "models" / "stage-hero.webp"
    if hero.exists():
        dst = ROOT / "models" / "stage-hero-840.webp"
        size = shrink(hero, dst, WEBP_QUALITY)
        print(f"{dst.relative_to(ROOT)} {size} {dst.stat().st_size // 1024} kB")


if __name__ == "__main__":
    main()
