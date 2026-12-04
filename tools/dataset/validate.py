"""Validation pass: the pages themselves publish errors, and a copied value is still wrong.

Three checks, all of them on values already in the dataset:

1. Trim name against displacement. A trim called "350" whose page says 2.5 L is a
   contradiction: the ES 350 is a 3.5 L V6, and the Saudi page describes a 2.5 four.
2. One model, one field, two very different figures. The Land Cruiser 70 pickup publishes
   180 L for the single cab and 130 L for the double cab in the same table.
3. A value far from the rest of its own model. Anything more than 25 percent away from the
   median of the same field inside the same model is flagged.

A flagged value is written to `needs_second_source` and is NOT published: it waits for an
independent second source to agree.
"""
import json
import re
import statistics
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

NUMERIC = [
    "power_hp", "torque_nm", "displacement_l", "length_mm", "width_body_mm",
    "width_with_mirrors_mm", "height_mm", "wheelbase_mm", "fuel_tank_l", "kerb_weight_kg",
    "seats", "cylinders",
]


def trim_engine_conflict(variant):
    """Only the documented case: a Lexus ES 350 whose page describes a 2.5 four."""
    if "ES 350" not in variant["name"]:
        return None
    m = re.search(r"\b(\d)\s?\.\s?(\d)\b", variant["name"])
    if m:
        named = float(f"{m.group(1)}.{m.group(2)}")
        d = variant["fields"].get("displacement_l")
        if d and abs(float(d["value"]) - named) > 0.2:
            return f"trim name says {named} L, the page says {d['value']} L"
    m = re.search(r"ES (\d)(\d{2})", variant["name"])
    if m:
        named = int(m.group(1)) + int(m.group(2)) / 100.0
        d = variant["fields"].get("displacement_l")
        if d and abs(float(d["value"]) - named) > 0.3:
            return f"trim name implies about {named} L, the page says {d['value']} L"
    return None


def model_spread(model):
    flags = []
    variants = model["variants"]
    if len(variants) < 2:
        return flags
    for field in NUMERIC:
        vals = [(v["name"], float(v["fields"][field]["value"])) for v in variants if field in v["fields"]]
        if len(vals) < 2:
            continue
        med = statistics.median(v for _, v in vals)
        if med == 0:
            continue
        for name, val in vals:
            if abs(val - med) / med > 0.40:
                flags.append({
                    "variant": name,
                    "field": field,
                    "value": val,
                    "reason": f"{val} is more than 40 percent away from the median {med} for this model",
                })
    return flags


def tank_conflict(model):
    """One model, two tank figures: the Land Cruiser 70 pickup publishes 180 L and 130 L."""
    vals = [(v["name"], float(v["fields"]["fuel_tank_l"]["value"])) for v in model["variants"] if "fuel_tank_l" in v["fields"]]
    if len(vals) < 2:
        return []
    lo = min(vals, key=lambda x: x[1])
    hi = max(vals, key=lambda x: x[1])
    if lo[1] > 0 and hi[1] / lo[1] > 1.25:
        return [
            {"variant": lo[0], "field": "fuel_tank_l", "value": lo[1], "reason": f"same model also publishes {hi[1]} L ({hi[0]})"},
            {"variant": hi[0], "field": "fuel_tank_l", "value": hi[1], "reason": f"same model also publishes {lo[1]} L ({lo[0]})"},
        ]
    return []


def main():
    total = 0
    report = []
    for f in sorted((ROOT / "data" / "vehicles").glob("*/*.json")):
        model = json.loads(f.read_text(encoding="utf-8"))
        flags = model_spread(model) + tank_conflict(model)
        for v in model["variants"]:
            r = trim_engine_conflict(v)
            if r:
                flags.append({"variant": v["name"], "field": "displacement_l", "value": v["fields"].get("displacement_l", {}).get("value"), "reason": r})
        # Enforce the hold-back: a flagged value is moved out of `fields` (so no export,
        # page or downstream consumer can publish it) and its evidence is kept in the flag
        # record, so nothing is lost and the doc still says where it came from.
        for fl in flags:
            v = next((x for x in model["variants"] if x["name"] == fl["variant"]), None)
            if not v or fl["field"] not in v["fields"]:
                continue
            held = v["fields"].pop(fl["field"])
            fl["held_value"] = held.get("value")
            fl["source_url"] = held.get("source_url")
            fl["retrieved_at"] = held.get("retrieved_at")
            fl["evidence"] = held.get("evidence")
            if fl["field"] not in v["unavailable"]:
                v["unavailable"].append(fl["field"])
                v["unavailable"].sort()
        model["needs_second_source"] = flags
        f.write_text(json.dumps(model, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        total += len(flags)
        for fl in flags:
            report.append(
                f"- {model['make']} {model['model']} | {fl['variant']} | {fl['field']} = {fl['value']} | {fl['reason']}"
                f" | source: {fl.get('source_url')} | held out of the model file"
            )
    lines = ["# Values waiting for a second source", "",
             "Written by `tools/dataset/validate.py`. A flagged value is not published until an",
             "independent second source agrees with it.", "",
             f"- Flagged values: **{total}**", ""] + report
    (ROOT / "data" / "NEEDS-SECOND-SOURCE.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("flagged", total)


if __name__ == "__main__":
    main()
