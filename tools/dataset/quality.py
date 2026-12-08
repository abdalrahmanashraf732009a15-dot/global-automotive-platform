"""Automotive data-quality checks over the canonical dataset (data/vehicles/**/*.json).

Every check here answers a question the dataset can be wrong about without any single row
looking broken: two spellings of one manufacturer, a PS figure stored as HP, litres that
disagree with cubic centimetres, a price range that is upside down, a drivetrain code that
contradicts the sentence it was read from.

Nothing in this file decides what is true. It reports what is inconsistent with something
else in the same repository, and every finding names the file, the row and the fields, so a
human can go back to the source page. A finding is a question, not a correction.

Usage:
  python3 tools/dataset/quality.py            # human summary, exit 1 on any finding
  python3 tools/dataset/quality.py --json     # machine-readable findings
  python3 tools/dataset/quality.py --quiet    # exit code only
"""
from __future__ import annotations

import hashlib
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
VEHICLES = ROOT / "data" / "vehicles"

# 1 PS = 0.98632007 hp (metric vs mechanical horsepower). The dataset keeps both on purpose,
# so when both are printed they must agree within rounding of the printed figures.
PS_TO_HP = 0.98632007

ALLOWED_UNITS = {
    "displacement_l": {"L", "l", "litre", "litres", "liter", "liters"},
    "displacement_cc": {"cc", "cm3", "cm3"},
    "power_hp": {"hp", "HP", "bhp"},
    "power_ps": {"PS", "ps"},
    "torque_nm": {"Nm", "nm"},
    "torque_front_nm": {"Nm", "nm"},
    "torque_rear_nm": {"Nm", "nm"},
    "length_mm": {"mm"},
    "width_body_mm": {"mm"},
    "width_with_mirrors_mm": {"mm"},
    "height_mm": {"mm"},
    "wheelbase_mm": {"mm"},
    "fuel_tank_l": {"L", "l"},
    "kerb_weight_kg": {"kg"},
    "boot_capacity_l": {"L", "l"},
    "top_speed_kph": {"km/h", "kph"},
    "acceleration_0_100_kph_s": {"s", "sec", "seconds"},
    "fuel_consumption_km_per_l": {"km/l", "km/L"},
}

MARKET_ALLOWED = {"Saudi Arabia", "Egypt", "Germany", "United Arab Emirates", "Kuwait", "Qatar"}
DRIVETRAIN_CODES = {"FWD", "RWD", "AWD", "4WD"}


# Two severities, on purpose.
#   error  - the repository contradicts itself (a value that cannot be true next to another value,
#            or a unit that is not the unit of the field). A human must look; the gate fails.
#   review - a question for a person: a name shared by two rows, a market written as prose, a code
#            outside the vocabulary. The gate does not fail, because nothing here is provably wrong.
SEVERITY = {
    "power-ps-hp-disagree": "error",
    "displacement-l-cc-disagree": "error",
    "price-range-inverted": "error",
    "negative-measurement": "error",
    "unit-not-recognised": "error",
    "model-year-out-of-range": "error",
    "duplicate-row": "error",
    "drivetrain-text-code-disagree": "error",
    "field-both-value-and-unavailable": "error",
    "make-slug-not-canonical": "error",
    "make-not-equal-to-directory": "error",
    "directory-not-equal-to-make": "error",
    "row-name-collision": "review",
    "market-unrecognised": "review",
    "drivetrain-code-not-controlled": "review",
    "model-name-drift": "review",
    "price-without-currency": "review",
    "torque-basis-mismatch": "review",
}


def findings() -> list:
    out = []

    def add(kind, where, detail, fields=()):
        out.append({"kind": kind, "where": where, "detail": detail, "fields": list(fields)})

    files = sorted(VEHICLES.glob("*/*.json"))
    makes = set()
    model_names = defaultdict(set)
    row_keys = defaultdict(list)

    for path in files:
        doc = json.loads(path.read_text(encoding="utf-8"))
        where = f"{path.relative_to(ROOT)}"
        make, model = doc["make"], doc["model"]
        makes.add(make)
        model_names[make].add(model)

        if not re.fullmatch(r"[a-z0-9-]+", make):
            add("make-slug-not-canonical", where, f"make {make!r} is not a lowercase slug", ["make"])
        market = doc.get("market", "")
        base_market = market.split("(")[0].strip()
        if base_market not in MARKET_ALLOWED:
            add("market-unrecognised", where, f"market {market!r} is not in the controlled list", ["market"])

        for v in doc["variants"]:
            row = f"{where} :: {v['name']}"
            f = v["fields"]
            key = (make.lower(), model.lower(), base_market.lower(), v["name"].strip().lower())
            sig = hashlib.sha256(json.dumps(f, sort_keys=True).encode()).hexdigest()[:12]
            row_keys[key].append((row, sig))

            for field, cell in f.items():
                unit = cell.get("unit")
                if unit is not None and field in ALLOWED_UNITS and unit not in ALLOWED_UNITS[field]:
                    add("unit-not-recognised", row, f"{field} carries unit {unit!r}", [field])
                if isinstance(cell.get("value"), (int, float)) and cell["value"] < 0:
                    add("negative-measurement", row, f"{field} = {cell['value']}", [field])

            if "power_hp" in f and "power_ps" in f:
                hp, ps = f["power_hp"]["value"], f["power_ps"]["value"]
                if isinstance(hp, (int, float)) and isinstance(ps, (int, float)) and ps:
                    # PS and hp differ by 1.37%, which is exactly the size of the mistake this
                    # check exists to catch, so the tolerance must sit below it and still allow
                    # the half-unit rounding of a printed figure (about 0.34% at 150 PS).
                    expected = ps * PS_TO_HP
                    if abs(hp - expected) > max(1.0, 0.008 * expected):
                        add("power-ps-hp-disagree", row,
                            f"power_hp {hp} vs power_ps {ps} (expected about {expected:.1f} hp from the PS figure)",
                            ["power_hp", "power_ps"])

            if "displacement_l" in f and "displacement_cc" in f:
                litres, cc = f["displacement_l"]["value"], f["displacement_cc"]["value"]
                if isinstance(litres, (int, float)) and isinstance(cc, (int, float)) and litres:
                    if abs(cc - litres * 1000) > max(30, 0.01 * litres * 1000):
                        add("displacement-l-cc-disagree", row,
                            f"displacement_l {litres} vs displacement_cc {cc}",
                            ["displacement_l", "displacement_cc"])

            if all(k in f for k in ("torque_nm", "torque_front_nm", "torque_rear_nm")):
                total = f["torque_front_nm"]["value"] + f["torque_rear_nm"]["value"]
                if isinstance(f["torque_nm"]["value"], (int, float)) and abs(total - f["torque_nm"]["value"]) > 0.25 * max(total, 1):
                    add("torque-basis-mismatch", row,
                        f"torque_nm {f['torque_nm']['value']} vs front+rear {total} (different measurement basis?)",
                        ["torque_nm", "torque_front_nm", "torque_rear_nm"])

            if "drivetrain_code" in f and "drivetrain" in f:
                code = str(f["drivetrain_code"]["value"]).upper()
                if code and code not in DRIVETRAIN_CODES:
                    add("drivetrain-code-not-controlled", row, f"drivetrain_code {code!r}", ["drivetrain_code"])
                elif code:
                    text = str(f["drivetrain"]["value"]).upper()
                    aliases = {"AWD": ("AWD", "ALL-WHEEL", "ALL WHEEL", "4MATIC", "XDRIVE", "QUATTRO", "4MOTION"),
                               "4WD": ("4WD", "FOUR-WHEEL", "FOUR WHEEL"),
                               "FWD": ("FWD", "FRONT-WHEEL", "FRONT WHEEL", "2WD"),
                               "RWD": ("RWD", "REAR-WHEEL", "REAR WHEEL")}
                    if not any(a in text for a in aliases[code]):
                        add("drivetrain-text-code-disagree", row,
                            f"drivetrain_code {code} but text {text!r}", ["drivetrain", "drivetrain_code"])

            if "price_min" in f and "price_max" in f:
                lo, hi = f["price_min"]["value"], f["price_max"]["value"]
                if isinstance(lo, (int, float)) and isinstance(hi, (int, float)) and lo > hi:
                    add("price-range-inverted", row, f"price_min {lo} > price_max {hi}", ["price_min", "price_max"])
            if ("price_min" in f or "price_max" in f) and "price_currency" not in f:
                add("price-without-currency", row, "a price is present and price_currency is not", ["price_currency"])

            declared_missing = set(v.get("unavailable") or ()) | set(v.get("not_recorded") or ())
            for code in sorted(declared_missing & set(f)):
                add("field-both-value-and-unavailable", row,
                    f"{code} carries a value and is also declared unavailable/not recorded", [code])

            if "model_year" in f:
                year = f["model_year"]["value"]
                if isinstance(year, int) and not (1980 <= year <= 2030):
                    add("model-year-out-of-range", row, f"model_year {year}", ["model_year"])

    # A shared name is not a duplicate: two MODEL-LEVEL rows can describe two different spec blocks.
    # A duplicate is two rows with the same name AND the same field values.
    for key, rows in row_keys.items():
        if len(rows) < 2:
            continue
        sigs = [sig for _, sig in rows]
        places = [r for r, _ in rows]
        if len(set(sigs)) < len(sigs):
            add("duplicate-row", places[0], f"{len(sigs)} rows share name and field values {key}: {places}")
        else:
            add("row-name-collision", places[0],
                f"{len(sigs)} different rows share make/model/market/variant {key}; the export carries no row id, "
                f"so a consumer keyed on the name collapses them: {places}")

    slugs = {p.parent.name for p in files}
    for make in makes:
        if make not in slugs:
            add("make-not-equal-to-directory", make, f"make {make!r} has no directory of that name", ["make"])
    for slug in slugs:
        if slug not in makes:
            add("directory-not-equal-to-make", slug, f"directory {slug!r} holds no model whose make is {slug!r}", ["make"])

    for make, names in model_names.items():
        norm = defaultdict(set)
        for n in names:
            norm[re.sub(r"[^a-z0-9]", "", n.lower())].add(n)
        for _, variants in norm.items():
            if len(variants) > 1:
                add("model-name-drift", make, f"one make spells a model more than one way: {sorted(variants)}", ["model"])

    for f in out:
        f["severity"] = SEVERITY.get(f["kind"], "review")
    return out


def main(argv) -> int:
    global ROOT, VEHICLES
    for i, a in enumerate(argv):
        if a == "--root" and i + 1 < len(argv):
            ROOT = Path(argv[i + 1]).resolve()
            VEHICLES = ROOT / "data" / "vehicles"
    found = findings()
    errors = [f for f in found if f["severity"] == "error"]
    if "--json" in argv:
        print(json.dumps(found, indent=1))
    elif "--quiet" not in argv:
        counts = Counter((f["severity"], f["kind"]) for f in found)
        if not found:
            print("dataset quality: no findings")
        else:
            print(f"dataset quality: {len(errors)} error(s), {len(found) - len(errors)} review item(s)")
            for (sev, kind), n in counts.most_common():
                print(f"  [{sev}] {kind}: {n}")
            for f in found[:40]:
                print(f"  - [{f['severity']}/{f['kind']}] {f['where']}: {f['detail']}")
            if len(found) > 40:
                print(f"  ... and {len(found) - 40} more (use --json)")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
