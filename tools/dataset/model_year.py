"""D1: model_year is populated only from a page that states it, and every other row says why.

Source of truth: data/MODEL-YEAR-SOURCES.json, built by fetching each model's source page once
on 2026-12-04 and looking for a model-year statement in the page title, in the grade headings,
and anywhere in the page text after image links and URLs were stripped. Each published year
carries the exact line it was read from; each model that publishes none carries the page URL and
the reason, and that reason is written onto every one of its rows.

Usage: python3 tools/dataset/model_year.py
"""
import json
from pathlib import Path
from common import format_dataset

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "data" / "MODEL-YEAR-SOURCES.json"
CHECKED_AT = "2026-12-04"


def anchor_text(evidence):
    """The page text, or the anchor when the evidence is a locator rather than a quote."""
    if isinstance(evidence, dict):
        kind = evidence.get("kind", "anchor")
        line = evidence.get("line")
        return f"{kind} {line}" if line else kind
    return evidence


def main():
    src = json.loads(SRC.read_text(encoding="utf-8"))
    published, missing = src["published"], src["not_published"]
    rows_published = rows_missing = 0
    report = ["# D1 model_year status", "", f"Each source page was fetched once on {CHECKED_AT}.", ""]
    for path in sorted((ROOT / "data" / "vehicles").glob("*/*.json")):
        doc = json.loads(path.read_text(encoding="utf-8"))
        key = f"{doc['make']}/{doc['model']}"
        if key in published:
            p = published[key]
            for v in doc["variants"]:
                v["fields"]["model_year"] = {
                    "value": p["model_year"],
                    "source_url": p["source_url"],
                    "retrieved_at": CHECKED_AT,
                    "evidence": p["evidence"],
                }
                if "model_year" in v.get("unavailable", []):
                    v["unavailable"].remove("model_year")
                rows_published += 1
            report.append(f"- {key}: {p['model_year']} (evidence: {anchor_text(p['evidence'])})")
        elif key in missing:
            m = missing[key]
            reason = m["reason"]
            for v in doc["variants"]:
                v.setdefault("unavailable_reason", {})["model_year"] = reason
                if "model_year" not in v.get("unavailable", []):
                    v.setdefault("unavailable", []).append("model_year")
                rows_missing += 1
            doc.setdefault("field_status", {})["model_year"] = {
                "state": "not_published",
                "checked_at": CHECKED_AT,
                "source_url": m["source_url"],
                "reason": reason,
            }
            report.append(f"- {key}: not published ({m['source_url']})")
        else:
            raise SystemExit(f"{key} has no model-year status in {SRC.name}")
        path.write_text(json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    report.insert(3, f"Rows with a published year: {rows_published}. Rows that record why there is none: {rows_missing}.")
    report.insert(4, "")
    (ROOT / "data" / "MODEL-YEAR.md").write_text("\n".join(report) + "\n", encoding="utf-8")
    print(f"rows with a year: {rows_published}, rows with a recorded reason: {rows_missing}")


if __name__ == "__main__":
    main()
    format_dataset()
