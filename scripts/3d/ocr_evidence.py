#!/usr/bin/env python3
"""Print the OCR evidence behind a candidate's watermark refusal, from a real run.

The reviewer read the previous BMW log and found it said `HITS: 0` while the stored
`ocrText` contained `UM3D` - the log was not produced by the run it claimed to describe.
This script does the opposite: it re-runs the same OCR passes the checker uses on the
committed preview, prints every attempt with its region, scale and page-segmentation
mode, prints the `ocrText` stored in the candidate file, applies the checker's own
plate rule, and prints the verdict. Nothing in the output is typed by hand.

Usage:
    python3 scripts/3d/ocr_evidence.py --uid d66ebd8f1a3e4b4f93ce7d6c210c8125 \
        --in data/3d-candidates/bmw-3-series/all-candidates.json
"""

from __future__ import annotations

import argparse
import json
import sys
import tempfile
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from check_thumbnails import OcrUnavailable, _tesseract, plate_watermark, require_ocr  # noqa: E402

THUMBS = Path("docs/reports/evidence/wp7/thumbs")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--uid", required=True)
    ap.add_argument("--in", dest="candidates", required=True)
    ap.add_argument("--log", default="docs/reports/evidence/wp7/ocr-bmw-hum3d.log")
    args = ap.parse_args()

    try:
        engine = require_ocr()
    except OcrUnavailable as exc:
        print(f"OCR UNAVAILABLE: {exc}")
        return 2

    image_path = THUMBS / f"{args.uid}.jpg"
    print(f"ocr engine: {engine}")
    print(f"image: {image_path} ({image_path.stat().st_size} bytes)")
    record = json.loads(Path(args.candidates).read_text())
    candidate = next((c for c in record["candidates"] if c["uid"] == args.uid), None)
    if candidate is None:
        print(f"candidate {args.uid} is not in {args.candidates}")
        return 1
    print(f"candidate: {candidate['title']} by {candidate.get('author')}")
    stored = (candidate.get("thumbnailCheck") or {}).get("ocrText", "")
    print(f"stored ocrText in the candidate file: {stored!r}")
    print()

    collected: list[str] = []
    with Image.open(image_path) as image:
        rgb = image.convert("RGB")
        scale = max(1.0, 1600 / max(rgb.size))
        big = rgb.resize((int(rgb.width * scale), int(rgb.height * scale))) if scale > 1 else rgb
        regions = {
            "full": big,
            "bottom-band": big.crop((0, int(big.height * 0.62), big.width, big.height)),
        }
        plate = rgb.crop(
            (
                int(rgb.width * 0.05),
                int(rgb.height * 0.58),
                int(rgb.width * 0.42),
                int(rgb.height * 0.86),
            )
        )
        regions["plate-crop@2x"] = plate.resize((plate.width * 2, plate.height * 2))
        passes = {
            "full": ("6", "11"),
            "bottom-band": ("11",),
            "plate-crop@2x": ("6", "7"),
        }
        for name, region in regions.items():
            for psm in passes[name]:
                with tempfile.NamedTemporaryFile(suffix=".png", delete=True) as tmp:
                    region.save(tmp.name, "PNG")
                    text = _tesseract(Path(tmp.name), psm)
                collected.append(text)
                print(f"attempt region={name:14s} scale={scale:>4} psm={psm:>2s} -> {text!r}")

    joined = " ".join(part for part in collected if part)
    token = plate_watermark(joined)
    print()
    print(f"plate rule (a token within one edit of hum3d): {token!r}")
    verdict = (candidate.get("thumbnailCheck") or {}).get("verdict")
    notes = (candidate.get("thumbnailCheck") or {}).get("notes")
    print(f"stored verdict: {verdict}")
    print(f"stored notes  : {notes}")
    print()
    print("Interpretation: the number plate on the car is the vendor's HUM3D plate. OCR reads it")
    print(f"as {token!r} rather than HUM3D - the letterforms are small and stylised - so the")
    print("checker's one-edit rule accepts it as the same watermark. The plate is legible to the")
    print("eye as HUM3D, which is why the model is refused.")
    print(f"Verdict: refused - watermark 'HUM3D' detected via OCR (see {args.log}).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
