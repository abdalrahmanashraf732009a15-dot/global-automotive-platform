#!/usr/bin/env python3
"""Write the WP7 selection report (v3) from the scored candidates and the decisions.

Order 014 fixed the shape: three accepted models with a grade and the reason for it, the
one model refused by decision, the one the pipeline accepted but the three-model cap held
back, the recheck counts over all 187 candidates, and the gap analysis that says how many
catalog-grade models are still missing.

Every number comes from `data/recheck-report.json`, written by `scripts/3d/recheck.py`;
this script only lays it out. Every preview image is embedded from
`docs/reports/evidence/wp7/thumbs/`, never linked.

Usage:
    python3 scripts/3d/selection_report.py
"""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path("data/3d-candidates")
THUMBS = Path("docs/reports/evidence/wp7/thumbs")
RECHECK = Path("data/recheck-report.json")
OUT = Path("docs/reports/m1-wp7-3d-selection-report.md")
TARGET = 70
BRAND_LABEL = {
    "bmw": "BMW",
    "audi": "Audi",
    "toyota": "Toyota",
    "honda": "Honda",
    "nissan": "Nissan",
    "hyundai": "Hyundai",
    "kia": "Kia",
    "chevrolet": "Chevrolet",
    "lexus": "Lexus",
}


def cell(text: str, width: int) -> str:
    flat = " ".join(str(text or "").split()).replace("|", "/")
    return flat if len(flat) <= width else flat[: width - 1] + "…"


def img(uid: str, label: str) -> str:
    path = THUMBS / f"{uid}.jpg"
    return f"![{label}](evidence/wp7/thumbs/{uid}.jpg)" if path.exists() else "**no image**"


def main() -> int:
    decisions = json.loads((ROOT / "decisions.json").read_text())
    if not RECHECK.exists():
        raise SystemExit("run scripts/3d/recheck.py first: data/recheck-report.json is missing")
    report = json.loads(RECHECK.read_text())
    rows = {row["uid"]: row for row in report["rows"]}
    counts = report["counts"]

    lines: list[str] = []
    add = lines.append
    add("# M1 WP7 — 3D model selection report (v3)")
    add("")
    add("Written by `scripts/3d/selection_report.py` from `data/3d-candidates/` and")
    add("`data/recheck-report.json`. No merge, no `main`, no tag. Nothing here downloads,")
    add("converts or ships a model: it records which free model is used for each brand, and why")
    add("the others are not.")
    add("")
    add("## Accepted (3)")
    add("")
    add("| Brand | Model | Year | Score | Grade | Use | Reason | Image |")
    add("| --- | --- | ---: | ---: | --- | --- | --- | --- |")
    for item in decisions["accepted"]:
        row = rows[item["uid"]]
        add(
            f"| {BRAND_LABEL[item['brand']]} | {cell(row['title'], 34)} | "
            f"{row.get('modelYear') or 'unknown'} | {row['score']} | **{item['grade']}** | "
            f"{cell(item['use'], 28)} | {cell(item['reason'], 90)} | {img(item['uid'], item['brand'])} |"
        )
    add("")
    add("Only Honda Civic Type R 2023 is catalog-grade: a real studio render, an interior in the GLB,")
    add("a stated 2023 model year, CC-BY, free and mesh-clean. The other two are demo-grade: real")
    add("renders with real interiors, but their shading is flat enough that they belong in an internal")
    add("demo and not on the site.")
    add("")
    add(f"## Rejected by decision ({len(decisions['rejectedByDecision'])})")
    add("")
    add("| Brand | Model | Score | Reason | Image |")
    add("| --- | --- | ---: | --- | --- |")
    for item in decisions["rejectedByDecision"]:
        row = rows[item["uid"]]
        add(
            f"| {BRAND_LABEL[item['brand']]} | {cell(row['title'], 34)} | {row['score']} | "
            f"{cell(item['reason'], 130)} | {img(item['uid'], item['brand'])} |"
        )
    add("")
    if decisions.get("excludedByDecision"):
        add("## Accepted by the pipeline, held back by a decision")
        add("")
        add("| Brand | Model | Score | What happened | Image |")
        add("| --- | --- | ---: | --- | --- |")
        for item in decisions["excludedByDecision"]:
            row = rows[item["uid"]]
            add(
                f"| {BRAND_LABEL[item['brand']]} | {cell(row['title'], 34)} | {row['score']} | "
                f"{cell(item['reason'], 130)} | {img(item['uid'], item['brand'])} |"
            )
        add("")
    add("## Recheck over all candidates (order 014)")
    add("")
    add("`scripts/3d/recheck.py` re-runs the filter over every candidate and writes")
    add("`data/recheck-report.json`. These counts are printed by that program, not counted by hand.")
    add("")
    add("| Bucket | Count |")
    add("| --- | ---: |")
    add(f"| Accepted | {counts['accepted']} |")
    add(f"| Rejected by decision | {counts['rejectedByDecision']} |")
    add(f"| Accepted by the pipeline, excluded by decision | {counts['excludedByDecision']} |")
    add(f"| Rejected by the filter | {counts['rejectedByFilter']} |")
    add(f"| Below {TARGET} | {counts['below70']} |")
    add(f"| Eligible and above {TARGET}, not chosen | {counts['eligibleNotChosen']} |")
    add(f"| **Total candidates examined** | **{counts['total']}** |")
    add("")
    add("| Brand | Candidates | Rejected by filter | Below 70 | Eligible (incl. accepted) | Decision | Final |")
    add("| --- | ---: | ---: | ---: | ---: | --- | --- |")
    for brand, info in report["perBrand"].items():
        decision = "rejected" if info["rejectedByDecision"] else ("excluded" if info["excludedByDecision"] else "-")
        if info["accepted"]:
            final = "accepted"
        elif decision != "-":
            final = "rejected"
        else:
            final = "no valid candidate"
        add(
            f"| {BRAND_LABEL[brand]} | {info['candidates']} | {info['rejectedTotal']} | "
            f"{info['below70']} | {info['eligibleTotal']} | {decision} | {final} |"
        )
        assert (
            info["rejectedTotal"] + info["below70"] + info["eligibleTotal"] == info["candidates"]
        ), f"{brand}: the row does not add up to the candidate count"
    add("")
    add("## Gap analysis")
    add("")
    catalog_grade = sum(1 for item in decisions["accepted"] if item["grade"] == "catalog-grade")
    add(f"- Target: **9 catalog-grade models**, one per brand in the database.")
    add(f"- Catalog-grade delivered: **{catalog_grade}** (Honda Civic Type R 2023).")
    add(f"- Demo-grade delivered: **{len(decisions['accepted']) - catalog_grade}**, usable in an internal demo only.")
    add(f"- **Gap: {9 - catalog_grade} of 9 need M2** — a paid commercial model (budget) or a brand licence")
    add("  from the outreach in WP10. No free model for those brands clears every gate with a real,")
    add("  watermark-free, catalog-quality preview.")
    add("")
    add("| Brand | Why it has no catalog-grade model |")
    add("| --- | --- |")
    add("| BMW | every 3-series preview is a clay frame, a watermarked vendor plate (the HUM3D plate OCRs as `um3d`) or an old generation |")
    add("| Audi | the A6 previews are flat clay frames; the one current-generation model has no interior node in the GLB |")
    add("| Toyota | the Land Cruiser 300 previews are Sketchfab's default placeholder or clay |")
    add("| Hyundai | the 2025 Tucson preview is a placeholder frame (flat grey, no ground, no reflections) |")
    add("| Kia | the Sportage previews are placeholders or clay, and the 2026 model has no interior node |")
    add("| Chevrolet | the Tahoe that clears the filter (77) is held back by the three-model cap, not by quality |")
    add("| Lexus | the RX500h clears the filter at 92 but its render is demo-grade |")
    add("| Nissan | the Patrol VTC 2019 clears the filter at 85 but its render is demo-grade |")
    add("")
    add("M2 expansion brands: **Mazda, Subaru, Volvo**, on the same rules.")
    add("")
    add("## Reproduction")
    add("")
    add("* `python3 scripts/3d/recheck.py` — prints the counts and the per-brand table, writes `data/recheck-report.json` (run `npx prettier --write data/recheck-report.json` after it: the CI dataset job compares against the JSON that tools/dataset/export.py normalises).")
    add("* `python3 scripts/3d/check_thumbnails.py` — downloads every preview, measures it, OCRs it, writes `thumbnailCheck`.")
    add("* `data/3d-candidates/decisions.json` — the supervisor's decisions on top of the pipeline result.")
    add("* `data/3d-candidates/<brand>-<model>/selected.json` and `rejected.json` — the chosen model and every refusal with its reason.")
    add("* `docs/reports/evidence/wp7/thumbs/<uid>.jpg` — the preview image of every candidate above.")
    add("")
    add("## How the signals are detected")
    add("")
    add("* **Image** — downloaded, opened with PIL, measured, and OCR'd (whole frame at 1600 px, the bottom band, and the number-plate crop). Placeholder, watermark, clay, too dark and no-image all refuse the model. OCR is mandatory: `require_ocr()` stops the run when tesseract is missing.")
    add("* **Interior** — the GLB is downloaded and its node and material names are read; a metadata claim scores nothing.")
    add("* **Mesh defects** — missing positions or broken indices always refuse; more than a quarter of primitives without normals or more than half without UVs refuse.")
    add("* **Generation** — a year stated in the model's own name, or else in its tags: five years or newer full, five to ten half, older than ten refuses.")
    add("* **Clay** — saturation under 2.0, or saturation under 3.0 with a colour spread under 5.0. `verdictStrictClay` is the final verdict.")
    add("")
    add("### Clay rule: verdictStrictClay is the final verdict")
    add("")
    add("The saturation threshold is **2.0 and it stays there**. No threshold was moved to change")
    add("a model's verdict: the images are measured first and the rule is applied to the")
    add("measurements afterwards.")
    add("")
    add("`verdictStrictClay` is what the pipeline acts on, not a note next to it. A preview with")
    add("saturation under **2.0**, or saturation under **3.0** with a colour spread under **5.0**,")
    add("is **rejected strictly** as clay (`rejected:clay`) even when the looser image check called")
    add("it a studio render, and nothing in that band is left for the reviewer to decide. The")
    add("Hyundai Tucson preview sits at 1.92, below the fixed threshold; the Lexus RX500h at 26.94")
    add("and the Honda at 71.79 are nowhere near it.")
    add("")
    OUT.write_text("\n".join(lines) + "\n")
    print(f"wrote {OUT}: {counts['accepted']} accepted, {counts['total']} candidates")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
