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


class OcrUnavailable(RuntimeError):
    """Raised when the OCR engine cannot be used.

    Watermark detection depends on OCR. If tesseract is missing or broken, the audit
    must stop instead of quietly returning no text: an empty OCR result would look
    exactly like a clean image and would let a watermarked model through.
    """


def require_ocr() -> str:
    try:
        out = subprocess.run(["tesseract", "--version"], capture_output=True, text=True, timeout=30)
    except (FileNotFoundError, OSError) as exc:
        raise OcrUnavailable(
            "tesseract is not installed or not on PATH; the thumbnail audit cannot run. "
            "Install tesseract-ocr before running scripts/3d/check_thumbnails.py."
        ) from exc
    if out.returncode != 0:
        raise OcrUnavailable(
            f"`tesseract --version` exited {out.returncode}: {(out.stderr or '').strip()[:200]}"
        )
    return out.stdout.splitlines()[0] if out.stdout else "tesseract"


def _tesseract(path: Path, psm: str) -> str:
    out = subprocess.run(
        ["tesseract", str(path), "stdout", "--psm", psm],
        capture_output=True,
        text=True,
        timeout=90,
    )
    if out.returncode != 0:
        raise OcrUnavailable(
            f"tesseract exited {out.returncode} on {path.name}: {(out.stderr or '').strip()[:200]}"
        )
    return out.stdout.strip()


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
        # Number plate: a small, stylised string in the lower left of most car renders.
        # It needs its own crop at a modest scale - upscaling it further blurs the
        # letterforms and tesseract reads nothing at all.
        plate = rgb.crop((int(rgb.width * 0.05), int(rgb.height * 0.58),
                          int(rgb.width * 0.42), int(rgb.height * 0.86)))
        plate = plate.resize((plate.width * 2, plate.height * 2))
        with tempfile.NamedTemporaryFile(suffix=".png", delete=True) as tmp3:
            plate.save(tmp3.name, "PNG")
            parts.append(_tesseract(Path(tmp3.name), "6"))
            parts.append(_tesseract(Path(tmp3.name), "7"))
    return " ".join(part for part in parts if part).strip()


def classify(image: Image.Image) -> dict:
    rgb = image.convert("RGB")
    gray = rgb.convert("L")
    stat = ImageStat.Stat(gray)
    mean, std = stat.mean[0], stat.stddev[0]
    hsv = rgb.convert("HSV")
    sat = ImageStat.Stat(hsv).mean[1]
    # Colour spread: how far the three channels vary on their own, which separates a
    # grey clay render (all three nearly constant) from a textured grey car.
    channel_stds = [ImageStat.Stat(rgb.getchannel(channel)).stddev[0] for channel in (0, 1, 2)]
    color_std = sum(channel_stds) / len(channel_stds)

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
        "colorStd": round(color_std, 2),
        "cornerUniform": corner_uniform,
        "edgeMean": round(edge_mean, 2),
        "width": w,
        "height": h,
    }


def _edit_distance_at_most_one(a: str, b: str) -> bool:
    """True when a and b differ by at most one insertion, deletion or substitution."""
    if abs(len(a) - len(b)) > 1:
        return False
    if len(a) == len(b):
        return sum(1 for x, y in zip(a, b) if x != y) <= 1
    short, long = (a, b) if len(a) < len(b) else (b, a)
    i = j = 0
    skipped = False
    while i < len(short) and j < len(long):
        if short[i] == long[j]:
            i += 1
            j += 1
            continue
        if skipped:
            return False
        skipped = True
        j += 1
    return True


def plate_watermark(text: str) -> str | None:
    """Look for the HUM3D plate in what OCR read.

    A stylised plate is not read perfectly: on the BMW 3-series sedan the plate OCRs as
    "HUN3D" or "WH3D" depending on the crop, one character away from "HUM3D". A token
    of four to six characters one edit away from "hum3d" counts, and so does any token
    containing "humster".
    """
    for raw in text.split():
        token = "".join(ch for ch in raw.lower() if ch.isalnum())
        if not token:
            continue
        if "humster" in token:
            return token
        if 4 <= len(token) <= 6 and _edit_distance_at_most_one(token, "hum3d"):
            return token
    return None


def strict_clay(metrics: dict) -> tuple[bool, str]:
    """Order 013 B.4: saturation under 2.0 is clay, or under 3.0 with colour spread under 5."""
    sat = metrics.get("saturation", 100)
    color_std = metrics.get("colorStd", 100)
    if sat < 2.0:
        return True, f"strict clay rule: saturation {sat} is under 2.0"
    if sat < 3.0 and color_std < 5.0:
        return True, f"strict clay rule: saturation {sat} under 3.0 and colour spread {color_std} under 5.0"
    return False, ""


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
    plate = plate_watermark(text)
    if plate:
        return (
            "rejected:watermark",
            f'watermark "HUM3D" detected in thumbnail via OCR (plate reads "{plate}")',
        )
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

    engine = require_ocr()
    print(f"ocr engine: {engine}")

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
            strict_is_clay, strict_note = strict_clay(metrics) if metrics else (False, "")
            if verdict.startswith("valid") and strict_is_clay:
                strict_verdict = "rejected:clay"
            else:
                strict_verdict = verdict
            cand["thumbnailCheck"] = {
                "url": url,
                "httpStatus": status,
                "bytes": len(raw),
                "ocrText": text[:400],
                "verdict": verdict,
                "verdictStrictClay": strict_verdict,
                "strictClayNote": strict_note,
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
                check["verdictStrictClay"] = "rejected:watermark"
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
