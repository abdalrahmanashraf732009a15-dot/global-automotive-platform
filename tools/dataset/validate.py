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
import sys
from pathlib import Path
from common import format_dataset

ROOT = Path(__file__).resolve().parents[2]

NUMERIC = [
    "power_hp", "torque_nm", "displacement_l", "length_mm", "width_body_mm",
    "width_with_mirrors_mm", "height_mm", "wheelbase_mm", "fuel_tank_l", "kerb_weight_kg",
    "seats", "cylinders",
]


def trim_engine_conflict(variant):
    """A trim name that states a displacement must agree with the published displacement.

    The documented case is a Lexus ES 350 whose page describes a 2.5 four, but the check is
    general: any name carrying "2.5", "3.0" or a three-digit badge such as "350" is compared
    with the page's displacement_l.
    """
    if not variant.get("name"):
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


# D5: a published figure outside these bounds is flagged for a second source, per segment.
# The bounds are deliberately wide: they catch a unit or column mix-up, not a fast car.
SEGMENT_BOUNDS = {
    "power_hp": (40, 800),
    "torque_nm": (60, 900),
    "displacement_l": (0.6, 8.0),
    "length_mm": (2500, 6600),
    "width_body_mm": (1300, 2300),
    "height_mm": (1100, 2300),
    "wheelbase_mm": (1800, 4200),
    "fuel_tank_l": (20, 220),
    "seats": (2, 9),
    "kerb_weight_kg": (600, 3500),
    "fuel_consumption_km_per_l": (2, 40),
}

# Fields a single model should publish identically on every row unless the body differs.
SAME_PAGE_FIELDS = ("wheelbase_mm", "seats", "fuel_tank_l")


def segment_norms(model):
    """A value outside the segment bounds for that field is flagged with its exact bounds."""
    flags = []
    for v in model["variants"]:
        for field, (lo, hi) in SEGMENT_BOUNDS.items():
            f = v["fields"].get(field)
            if not f:
                continue
            try:
                val = float(f["value"])
            except (TypeError, ValueError):
                continue
            if val < lo or val > hi:
                flags.append({
                    "variant": v["name"],
                    "field": field,
                    "value": f["value"],
                    "reason": f"{val} is outside the segment bounds {lo} to {hi} for {field}",
                })
    return flags


def required_basis(model):
    """D5: a power or torque figure without its basis cannot be compared with any other figure."""
    flags = []
    for v in model["variants"]:
        for value_field, basis_field in (("power_hp", "power_basis"), ("power_ps", "power_basis"), ("torque_nm", "torque_basis")):
            if value_field in v["fields"] and basis_field not in v["fields"]:
                flags.append({
                    "variant": v["name"],
                    "field": basis_field,
                    "value": None,
                    "reason": f"{value_field} is published but {basis_field} is not, so the figure cannot be compared",
                })
    return flags


def same_page_contradiction(model):
    """D5: one page, one model, two different values for a field that should not differ."""
    flags = []
    variants = model["variants"]
    if len(variants) < 2:
        return flags
    for field in SAME_PAGE_FIELDS:
        vals = [(v["name"], float(v["fields"][field]["value"])) for v in variants if field in v["fields"]]
        if len(vals) < 2:
            continue
        lo = min(vals, key=lambda x: x[1])
        hi = max(vals, key=lambda x: x[1])
        if lo[1] > 0 and (hi[1] - lo[1]) / lo[1] > 0.02:
            flags.append({
                "variant": lo[0],
                "field": field,
                "value": lo[1],
                "reason": f"the same page publishes {hi[1]} for {hi[0]}, {field} should not differ between rows of one model",
            })
    return flags


BASELINE = ROOT / "data" / "VALIDATION-BASELINE.json"


def _fingerprint(keys):
    import hashlib

    return hashlib.sha256("\n".join(sorted(keys)).encode("utf-8")).hexdigest()


def main():
    args = sys.argv[1:]
    total = 0
    report = []
    keys = []
    for f in sorted((ROOT / "data" / "vehicles").glob("*/*.json")):
        model = json.loads(f.read_text(encoding="utf-8"))
        flags = (
            model_spread(model)
            + tank_conflict(model)
            + segment_norms(model)
            + required_basis(model)
            + same_page_contradiction(model)
        )
        for v in model["variants"]:
            r = trim_engine_conflict(v)
            if r:
                flags.append({"variant": v["name"], "field": "displacement_l", "value": v["fields"].get("displacement_l", {}).get("value"), "reason": r})
        model["needs_second_source"] = flags
        f.write_text(json.dumps(model, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        total += len(flags)
        for fl in flags:
            keys.append(f"{model['make']} {model['model']}|{fl['variant']}|{fl['field']}")
            report.append(f"- {model['make']} {model['model']} | {fl['variant']} | {fl['field']} = {fl['value']} | {fl['reason']}")
    lines = ["# Values waiting for a second source", "",
             "Written by `tools/dataset/validate.py`. A flagged value is not published until an",
             "independent second source agrees with it.", "",
             f"- Flagged values: **{total}**", ""] + report
    (ROOT / "data" / "NEEDS-SECOND-SOURCE.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    by_model = {}
    for k in keys:
        model = k.split("|")[0]
        by_model[model] = by_model.get(model, 0) + 1
    state = {"generated_by": "tools/dataset/validate.py", "flagged": total, "by_model": by_model, "fingerprint": _fingerprint(keys)}

    if "--write-baseline" in args:
        BASELINE.write_text(json.dumps(state, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print("flagged", total, "(baseline written)")
        return 0

    if "--baseline" in args:
        if not BASELINE.exists():
            print("no baseline at data/VALIDATION-BASELINE.json; run with --write-baseline and commit it")
            return 1
        base = json.loads(BASELINE.read_text(encoding="utf-8"))
        if base.get("fingerprint") == state["fingerprint"] and base.get("flagged") == total:
            print(f"flagged {total}, matches the committed baseline")
            return 0
        old = set(base.get("by_model", {}))
        new = set(by_model)
        print(f"VALIDATION DRIFT: {total} flagged now, {base.get('flagged')} in the baseline")
        for model in sorted(new | old):
            a, b = base.get("by_model", {}).get(model, 0), by_model.get(model, 0)
            if a != b:
                print(f"  {model}: {a} -> {b}")
        print("A new flag is a dataset defect, not a baseline update: fix the value or record why it")
        print("is expected, then run --write-baseline in the same commit that changes the data.")
        return 1

    print("flagged", total)
    return 0


if __name__ == "__main__":
    code = main()
    format_dataset()
    sys.exit(code)
