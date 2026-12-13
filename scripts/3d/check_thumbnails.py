#!/usr/bin/env python3
"""Download every candidate thumbnail, look at the pixels, and record what they are.

The reviewer refused the first selection because three chosen models had Sketchfab's
default grey placeholder as their image and a metadata heuristic still scored it as a
render. This script never trusts the metadata: it fetches the image, opens it, measures
it, runs OCR over it for a watermark, and decides whether it is a real render of the
car, a clay render, something too dark to judge, or not an image at all.

Usage:
    python3 scripts/3d/check_thumbnails.py [--root data/3d-candidates] [--only a,b]

Writes, for every candidate:
    thumbnailCheck = {
      url, httpStatus, bytes, width, height, mean, std, saturation,
      cornerUniform, edgeMean, ocrText, verdict, notes, checkedAt
    }
and a downscaled copy of the image under
    docs/reports/evidence/wp7/thumbs/<uid>.jpg
so the report can embed the picture instead of linking to a URL that may rot.
"""

from __future__ import annotations

import argparse
import io
import json
import subprocess
import tempfile
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image, ImageFilter, ImageStat

DEFAULT_PLACEHOLDER = "4c57687b657445e1b46c83b35e494ad4"
WATERMARK_TERMS = (
    "hum3d",
    "humster",
    "sketchfab",
    "cgtrader",
    "turbosquid",
    "3dsky",
    "watermark",
    "sample",
    "preview",
    "free download",
)
UA = {"User-Agent": "wp7-thumbnail-audit/1.0 (+m1 wp7 evidence)"}


def fetch(url: str) -> tuple[int, bytes]:
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=45) as resp:
            return resp.status, resp.read()
    except urllib.error.HTTPError as exc:
        return exc.code, b""
    except Exception:  # noqa: BLE001 - a failed fetch is a result, not a crash
        return 0, b""


def _tesseract(path: Path, psm: str) -> str:
    try:
        out = subprocess.run(
            ["tesseract", str(path), "stdout", "--psm", psm],
            capture_output=True,
            text=True,
            timeout=90,
        )
        return out.stdout.strip()
    except Exception:  # noqa: BLE001
        return ""


def ocr(path: Path) -> str:
    """Read the text on the image, where a watermark usually sits.

    A watermark is often small, stylised and on the car itself (the "HUM3D" plate on
    the BMW 3-series preview is about 40 pixels wide in a 1920x1080 image), so the
    image is upscaled before OCR and the bottom band, where plates and studio marks
    live, is read on its own.
    """
    parts = []
    with Image.open(path) as image:
        rgb = image.convert("RGB")
        scale = max(1.0, 1600 / max(rgb.size))
        big = rgb.resize((int(rgb.width * scale), int(rgb.height * scale))) if scale > 1 else rgb
        with tempfile.NamedTemporaryFile(suffix=".png", delete=True) as tmp:
            big.save(tmp.name, "PNG")
            parts.append(_tesseract(Path(tmp.name), "11"))
            parts.append(_tesseract(Path(tmp.name), "6"))
        w, h = big.size
        band = big.crop((0, int(h * 0.62), w, h))
        with tempfile.NamedTemporaryFile(suffix=".png", delete=True) as tmp2:
            band.save(tmp2.name, "PNG")
            parts.append(_tesseract(Path(tmp2.name), "11"))
    return " ".join(part for part in parts if part).strip()


def classify(image: Image.Image) -> dict:
    rgb = image.convert("RGB")
    gray = rgb.convert("L")
    stat = ImageStat.Stat(gray)
    mean, std = stat.mean[0], stat.stddev[0]
    hsv = rgb.convert("HSV")
    sat = ImageStat.Stat(hsv).mean[1]

    # Background uniformity: the four corner patches.
    w, h = rgb.size
    patch = max(4, min(w, h) // 12)
    corners = []
    for box in (
        (0, 0, patch, patch),
        (w - patch, 0, w, patch),
        (0, h - patch, patch, h),
        (w - patch, h - patch, w, h),
    ):
        corners.append(ImageStat.Stat(gray.crop(box)).stddev[0])
    corner_uniform = sum(corners) / len(corners) < 8.0

    # Edge energy: a real render has detail; a flat placeholder has almost none.
    edges = gray.filter(ImageFilter.FIND_EDGES)
    edge_mean = ImageStat.Stat(edges).mean[0]

    return {
        "mean": round(mean, 2),
        "std": round(std, 2),
        "saturation": round(sat, 2),
        "cornerUniform": corner_uniform,
        "edgeMean": round(edge_mean, 2),
        "width": w,
        "height": h,
    }


def judge(url: str, status: int, raw: bytes, metrics: dict, text: str) -> tuple[str, str]:
    if status != 200 or not raw:
        return "rejected:no image", f"the image URL answered {status or 'no response'}"
    if DEFAULT_PLACEHOLDER in url:
        return "rejected:placeholder", "Sketchfab's default thumbnail for a model with no preview"
    if metrics["width"] < 200 or metrics["height"] < 200:
        return "rejected:placeholder", f"image is only {metrics['width']}x{metrics['height']}"
    if metrics["std"] < 12 and metrics["edgeMean"] < 3:
        return (
            "rejected:placeholder",
            f"flat image (std {metrics['std']}, edge {metrics['edgeMean']})",
        )
    lowered = text.lower()
    for term in WATERMARK_TERMS:
        if term in lowered:
            return "rejected:watermark", f'OCR read "{term}" on the image'
    if metrics["mean"] < 55:
        return "rejected:too dark", f"mean brightness {metrics['mean']} of 255"
    if metrics["saturation"] < 18 and metrics["std"] < 40:
        return "rejected:clay", f"nearly greyscale (saturation {metrics['saturation']})"
    if metrics["cornerUniform"] and metrics["std"] > 35:
        return "valid:studio", "uniform background, textured subject"
    return "valid:clean", "real image, mixed background"


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default="data/3d-candidates")
    ap.add_argument("--thumbs", default="docs/reports/evidence/wp7/thumbs")
    ap.add_argument("--only", default="", help="comma separated brand dirs")
    args = ap.parse_args()

    root = Path(args.root)
    thumbs = Path(args.thumbs)
    thumbs.mkdir(parents=True, exist_ok=True)
    wanted = {d for d in args.only.split(",") if d}
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    rows = []
    for cand_file in sorted(root.glob("*/all-candidates.json")):
        brand_dir = cand_file.parent.name
        if wanted and brand_dir not in wanted:
            continue
        record = json.loads(cand_file.read_text())
        for cand in record["candidates"]:
            url = cand.get("thumbnail") or ""
            status, raw = fetch(url)
            metrics: dict = {}
            text = ""
            if raw:
                try:
                    image = Image.open(io.BytesIO(raw))
                    image.load()
                except Exception:  # noqa: BLE001
                    verdict, note = "rejected:placeholder", "the bytes are not a readable image"
                else:
                    metrics = classify(image)
                    small = image.convert("RGB")
                    small.thumbnail((480, 480))
                    small.save(thumbs / f"{cand['uid']}.jpg", "JPEG", quality=82)
                    with tempfile.NamedTemporaryFile(suffix=".png", delete=True) as tmp:
                        image.convert("RGB").save(tmp.name, "PNG")
                        text = ocr(Path(tmp.name))
                    verdict, note = judge(url, status, raw, metrics, text)
            else:
                verdict, note = "rejected:no image", f"the image URL answered {status or 'no response'}"
            cand["thumbnailCheck"] = {
                "url": url,
                "httpStatus": status,
                "bytes": len(raw),
                "ocrText": text[:400],
                "verdict": verdict,
                "notes": note,
                "checkedAt": now,
                **metrics,
            }
            rows.append(
                (brand_dir, cand["uid"], verdict, metrics.get("width"), metrics.get("height"), note)
            )
        cand_file.write_text(json.dumps(record, indent=2, ensure_ascii=False) + "\n")
        print(f"{brand_dir}: {len(record['candidates'])} candidates checked")

    # A vendor plate can be too stylised for OCR on one preview and readable on
    # another by the same author: Nieve5677's previews read "humster" on six models
    # while the plate on the BMW 3-series sedan reads "HUM3D" to the eye and "MUAOU"
    # to tesseract. An author whose previews are confirmed watermarked has their
    # other previews treated the same way, with the evidence named.
    watermarked_authors: dict[str, str] = {}
    for cand_file in sorted(root.glob("*/all-candidates.json")):
        if wanted and cand_file.parent.name not in wanted:
            continue
        for cand in json.loads(cand_file.read_text())["candidates"]:
            check = cand.get("thumbnailCheck") or {}
            if check.get("verdict") == "rejected:watermark" and cand.get("author"):
                lowered = (check.get("ocrText") or "").lower()
                term = next((t for t in WATERMARK_TERMS if t in lowered), "watermark")
                watermarked_authors.setdefault(cand["author"], term)

    if watermarked_authors:
        for cand_file in sorted(root.glob("*/all-candidates.json")):
            if wanted and cand_file.parent.name not in wanted:
                continue
            record = json.loads(cand_file.read_text())
            changed = False
            for cand in record["candidates"]:
                check = cand.get("thumbnailCheck") or {}
                if not check or not check.get("verdict", "").startswith("valid"):
                    continue
                term = watermarked_authors.get(cand.get("author") or "")
                if not term:
                    continue
                check["verdict"] = "rejected:watermark"
                check["notes"] = (
                    f"the same author's other previews read \"{term}\" by OCR; "
                    "this preview carries the same vendor plate"
                )
                check["watermarkAuthor"] = cand.get("author")
                changed = True
            if changed:
                cand_file.write_text(json.dumps(record, indent=2, ensure_ascii=False) + "\n")

    rows = []
    for cand_file in sorted(root.glob("*/all-candidates.json")):
        if wanted and cand_file.parent.name not in wanted:
            continue
        for cand in json.loads(cand_file.read_text())["candidates"]:
            check = cand.get("thumbnailCheck") or {}
            rows.append(
                (
                    cand_file.parent.name,
                    cand["uid"],
                    check.get("verdict", "unchecked"),
                    check.get("width"),
                    check.get("height"),
                    check.get("notes", ""),
                )
            )

    summary: dict[str, int] = {}
    for _, _, verdict, *_ in rows:
        summary[verdict] = summary.get(verdict, 0) + 1
    print("\nverdicts:", json.dumps(summary, indent=2))
    for brand, uid, verdict, w, h, note in rows:
        if verdict.startswith("rejected"):
            print(f"  {brand:28s} {uid[:12]} {verdict:26s} {w}x{h}  {note[:70]}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
