"""D7 - fill thin fields from a named source, or record why the field stays blank.

Run:  python3 tools/dataset/second_source.py            # apply and write the report
      python3 tools/dataset/second_source.py --check    # report only, no writes

What it does
------------
1. Measures the thin-field inventory over every variant row in data/vehicles.
2. Applies the fills in data/SECOND-SOURCES.json. A fill only ever adds a value
   that was blank; an existing value is never overwritten (the run stops).
3. Attaches the second-source block from the corroboration entries to the field
   objects it agrees with, so the agreement travels with the value.
4. Writes data/SECOND-SOURCES.md: the inventory, every fill with its quote, every
   corroboration, every rejected source, and every field that stays blank with
   the recorded reason.

Evidence check: when the captured page text is available (--pages-dir, default
/tmp/pages) the label and value of each fill must both appear in that page, in
that order. If they do not, the run stops instead of writing a claim the page
does not support.
"""

from __future__ import annotations

import argparse
import glob
import json
import os
import re
import sys

from common import format_dataset

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DATA = os.path.join(ROOT, "data")
VEHICLES = os.path.join(DATA, "vehicles")
ENTRIES = os.path.join(DATA, "SECOND-SOURCES.json")
REPORT = os.path.join(DATA, "SECOND-SOURCES.md")
COVERAGE = os.path.join(DATA, "export", "coverage.json")

THIN_LIMIT = 0.5  # a field published on fewer than half the rows counts as thin


def load_vehicle_files() -> list[tuple[str, dict]]:
    out = []
    for path in sorted(glob.glob(os.path.join(VEHICLES, "*", "*.json"))):
        with open(path, encoding="utf-8") as fh:
            out.append((path, json.load(fh)))
    return out


def tracked_fields() -> list[str]:
    with open(COVERAGE, encoding="utf-8") as fh:
        return json.load(fh)["schema_fields"]


def rows(files) -> list[tuple[dict, dict]]:
    out = []
    for _, doc in files:
        for variant in doc["variants"]:
            out.append((doc, variant))
    return out


def inventory(files, fields, exclude_d7: bool = False) -> list[dict]:
    all_rows = rows(files)
    table = []
    for field in fields:
        have = sum(
            1
            for _, v in all_rows
            if field in v["fields"] and not (exclude_d7 and v["fields"][field].get("filled_by") == "D7")
        )
        table.append({"field": field, "filled": have, "rows": len(all_rows), "blank": len(all_rows) - have})
    return table


def thin(table) -> list[dict]:
    return [r for r in table if r["blank"] and r["filled"] / r["rows"] < THIN_LIMIT]


def snapshot_path(pages_dir: str, url: str) -> str | None:
    """Map a source URL to the captured text file, when one exists."""
    for fetch in sorted(glob.glob(os.path.join(pages_dir, "*.sh"))):
        with open(fetch, encoding="utf-8") as fh:
            for line in fh:
                if "|" not in line or "http" not in line:
                    continue
                name, fetched = line.strip().split("|", 1)
                if fetched.strip() == url:
                    candidate = os.path.join(pages_dir, name + ".txt")
                    if os.path.exists(candidate):
                        return candidate
    return None


def check_quote(path: str, label: str, value: str) -> bool:
    """The label and the value must both appear, label first, within one block."""
    text = open(path, encoding="utf-8", errors="replace").read()
    i = text.find(label)
    if i < 0:
        return False
    window = text[i : i + 400]
    return value in window


def page_values(path: str, label: str) -> list[str]:
    """Every value the page prints under this label, in page order."""
    lines = [l.strip() for l in open(path, encoding="utf-8", errors="replace").read().split("\n")]
    out = []
    for i, line in enumerate(lines):
        if label in line:
            for j in range(i + 1, min(i + 6, len(lines))):
                if lines[j]:
                    if not lines[j].startswith("-"):
                        out.append(lines[j])
                    break
    return out


def norm(value):
    if isinstance(value, str):
        return re.sub(r"[^a-z0-9.]", "", value.lower())
    if isinstance(value, float) and value.is_integer():
        return norm(int(value))
    return norm(str(value))


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="report only, write nothing")
    ap.add_argument("--pages-dir", default="/tmp/pages", help="directory holding the captured page text and fetch.sh")
    args = ap.parse_args()

    files = load_vehicle_files()
    fields = tracked_fields()
    with open(ENTRIES, encoding="utf-8") as fh:
        spec = json.load(fh)

    problems: list[str] = []
    applied: list[dict] = []

    # --- fills -------------------------------------------------------------
    for fill in spec["fills"]:
        doc = next((d for _, d in files if d["make"] == fill["make"] and d["model"] == fill["model"]), None)
        if doc is None:
            problems.append(f"no vehicle file for {fill['make']} {fill['model']}")
            continue
        url = fill["source"]["url"]
        if url not in [s.get("url") for s in doc.get("sources", [])]:
            problems.append(f"{fill['make']} {fill['model']}: {url} is not a source of this row")
        snap = snapshot_path(args.pages_dir, url)
        if snap:
            if not check_quote(snap, fill["evidence_label"], fill["evidence_value"]):
                problems.append(
                    f"{fill['make']} {fill['model']} {fill['field']}: quote not found in {os.path.basename(snap)}"
                )
        else:
            problems.append(
                f"{fill['make']} {fill['model']} {fill['field']}: no captured page for {url}, quote not verified"
            )
        targets = [v for v in doc["variants"] if "*" in fill["variants"] or v["name"] in fill["variants"]]
        for variant in targets:
            if fill["field"] in variant["fields"]:
                existing = variant["fields"][fill["field"]].get("value")
                if norm(existing) == norm(fill["value"]) and variant["fields"][fill["field"]].get("filled_by") == "D7":
                    applied.append({**fill, "variant": variant["name"], "state": "already present"})
                    continue
                problems.append(
                    f"{fill['make']} {fill['model']} {variant['name']} {fill['field']}: "
                    f"row already carries {existing}, fill would overwrite it"
                )
                continue
            if fill["field"] in variant.get("unavailable", []):
                variant["unavailable"] = [f for f in variant["unavailable"] if f != fill["field"]]
                variant.get("unavailable_reason", {}).pop(fill["field"], None)
            variant["fields"][fill["field"]] = {
                "value": fill["value"],
                "source_url": url,
                "retrieved_at": fill["source"]["retrieved_at"],
                "evidence": f"{fill['evidence_label']} {fill['evidence_value']}",
                "unit": fill["unit"],
                "source_type": "primary_page",
                "filled_by": "D7",
                "note": fill["note"],
            }
            applied.append({**fill, "variant": variant["name"], "state": "filled"})

    # --- corroborations ----------------------------------------------------
    corroborated: list[dict] = []
    for entry in spec["corroborations"]:
        doc = next((d for _, d in files if d["make"] == entry["make"] and d["model"] == entry["model"]), None)
        if doc is None:
            problems.append(f"no vehicle file for {entry['make']} {entry['model']}")
            continue
        snap = snapshot_path(args.pages_dir, entry["source"]["url"])
        if snap is None:
            problems.append(f"{entry['make']} {entry['model']}: no captured page for the second source")
            continue
        for field in entry["fields"]:
            label = entry["labels"][field]
            printed = page_values(snap, label)
            distinct = {norm(v) for v in printed}
            for variant in doc["variants"]:
                cell = variant["fields"].get(field)
                if cell is None:
                    corroborated.append(
                        {"model": doc["model"], "variant": variant["name"], "field": field,
                         "state": "row has no value", "printed": printed[:3]}
                    )
                    continue
                agrees = len(distinct) == 1 and norm(cell["value"]) in distinct
                state = "agrees" if agrees else "does not agree"
                if not agrees:
                    problems.append(
                        f"{doc['model']} {variant['name']} {field}: row says {cell['value']}, "
                        f"second source prints {printed[:3]}"
                    )
                else:
                    cell["second_source"] = {
                        "url": entry["source"]["url"],
                        "publisher": entry["source"]["publisher"],
                        "retrieved_at": entry["source"]["retrieved_at"],
                        "evidence": f"{label} {printed[0]}",
                        "agrees": True,
                    }
                corroborated.append(
                    {"model": doc["model"], "variant": variant["name"], "field": field,
                     "state": state, "row": cell["value"], "printed": printed[:3]}
                )

    if problems:
        print("STOP - nothing written:")
        for p in problems:
            print("  " + p)
        return 1

    if not args.check:
        for path, doc in files:
            with open(path, "w", encoding="utf-8") as fh:
                json.dump(doc, fh, indent=2, ensure_ascii=False)
                fh.write("\n")

    before = inventory(files, fields, exclude_d7=True)
    after = inventory(files, fields)
    thin_after = thin(after)
    filled_fields = {f["field"] for f in spec["fills"]}
    blank_reasons = spec["blank_reasons"]

    lines = ["# D7 - thin fields, their source, or the reason they stay blank", ""]
    lines.append("Written by `tools/dataset/second_source.py`. Every number below is produced by")
    lines.append("`python3 tools/dataset/second_source.py`, which reads `data/vehicles/*/*.json`")
    lines.append("and `data/SECOND-SOURCES.json`.")
    lines.append("")
    lines.append(f"Rows in the dataset: **{after[0]['rows']}**. Fields tracked: **{len(after)}**.")
    blanks_before = sum(r["blank"] for r in before)
    blanks_after = sum(r["blank"] for r in after)
    lines.append(f"Thin fields (published on fewer than half the rows): **before {len(thin(before))}, after {len(thin_after)}**.")
    lines.append(f"Blank cells over all {len(after)} fields: **before {blanks_before}, after {blanks_after}** ({blanks_before - blanks_after} filled).")
    lines.append("")
    lines.append("## Inventory")
    lines.append("")
    lines.append("| field | rows with a value before | rows with a value after | change |")
    lines.append("| --- | --- | --- | --- |")
    for b, a in zip(before, after):
        if not b["blank"]:
            continue
        change = a["filled"] - b["filled"]
        lines.append(f"| `{b['field']}` | {b['filled']} / {b['rows']} | {a['filled']} / {a['rows']} | {'+' + str(change) if change else '0'} |")
    lines.append("")
    lines.append("## Filled from the row's own named page")
    lines.append("")
    lines.append("Each of these was blank because the first extraction pass missed it. The value, the page,")
    lines.append("the fetch date and the quote travel with the field in the vehicle file.")
    lines.append("")
    lines.append("| model | field | value | page | quote |")
    lines.append("| --- | --- | --- | --- | --- |")
    for a in applied:
        lines.append(
            f"| {a['make']} {a['model']} | `{a['field']}` | {a['value']} {a['unit']} | {a['source']['publisher']} | `{a['evidence_label']} {a['evidence_value']}` |"
        )
    lines.append("")
    lines.append("## Second source: what it agreed with, and what was refused")
    lines.append("")
    lines.append("| model | field | row value | second source prints | result |")
    lines.append("| --- | --- | --- | --- | --- |")
    for c in corroborated:
        printed = ", ".join(c["printed"]) if c["printed"] else "-"
        row = c.get("row", "-")
        lines.append(f"| {c['model']} | `{c['field']}` | {row} | {printed} | {c['state']} |")
    lines.append("")
    for r in spec["rejections"]:
        lines.append(f"- **{r['make']} {r['model']} / {r['field']}** - {r['source']['publisher']} refused: {r['reason']}")
    lines.append("")
    lines.append("## Fields that stay blank, with the reason")
    lines.append("")
    lines.append("| field | rows blank | reason |")
    lines.append("| --- | --- | --- |")
    for a in thin_after:
        reason = blank_reasons.get(a["field"], "no reason recorded")
        lines.append(f"| `{a['field']}` | {a['blank']} / {a['rows']} | {reason} |")
    lines.append("")
    lines.append("## What is not proven here")
    lines.append("")
    lines.append("- A second source was found and read for one model only (Nissan Patrol, from the Dubai")
    lines.append("  site). For the other models the second-source search did not reach a page that")
    lines.append("  publishes the same grade, so those fields stay blank rather than carry a guess.")
    lines.append("- `source_type: primary_page` marks a value read from the row's own source page. It is")
    lines.append("  not an independent check: the same publisher could be wrong.")
    lines.append("")
    if args.check:
        print("check only, report not written")
        return 0
    with open(REPORT, "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines) + "\n")

    format_dataset()

    print(f"rows={after[0]['rows']} fields={len(after)} thin_before={len(thin(before))} thin_after={len(thin_after)}")
    print(f"fills cells={len(applied)} newly_written={sum(1 for a in applied if a['state'] == 'filled')} already_present={sum(1 for a in applied if a['state'] != 'filled')}")
    print(f"corroborations agrees={sum(1 for c in corroborated if c['state'] == 'agrees')} other={sum(1 for c in corroborated if c['state'] != 'agrees')}")
    print("wrote " + os.path.relpath(REPORT, ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main())
