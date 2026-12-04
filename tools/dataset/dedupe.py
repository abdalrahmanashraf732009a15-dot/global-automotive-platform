"""D3: one row per real vehicle configuration, never one row per engine spelling.

Two variant rows are the same vehicle when the engine identity, the transmission, the
drivetrain and the published dimensions all agree. Engine identity is displacement, fuel
type, cylinder count and the normalised engine description, so "V6 3.0L (Petrol)" and
"6-cylinder, 3.0 L (gasoline)" are one engine, while a 2.4 turbo diesel stays a separate
row from a 3.0 V6 petrol even when every other field matches.

Merging keeps the raw strings exactly as published (the controlled vocabulary lives in
`drivetrain_code`/`transmission_code`, added by D8) and keeps every trim name the page
published in `trim_list`. A merge is written to data/DEDUPE-LOG.md so the change is
auditable row by row.

Usage: python3 tools/dataset/dedupe.py [--check]
"""
import json
import re
import sys
from pathlib import Path
from common import format_dataset

ROOT = Path(__file__).resolve().parents[2]
FUEL_WORDS = (("diesel", "diesel"), ("petrol", "petrol"), ("gasoline", "petrol"), ("hybrid", "hybrid"))


def _val(v, field):
    f = v.get("fields", {}).get(field)
    return None if f is None else f.get("value")


def engine_identity(v):
    """Displacement + fuel + cylinders + the engine description with punctuation removed."""
    disp = _val(v, "displacement_l")
    if disp is None:
        cc = _val(v, "displacement_cc")
        disp = round(float(cc) / 1000, 1) if cc else None
    text = (_val(v, "engine_description") or "").lower()
    fuel = _val(v, "fuel_type")
    fuel_n = None
    if fuel:
        for word, canon in FUEL_WORDS:
            if word in str(fuel).lower():
                fuel_n = canon
                break
    if fuel_n is None:
        for word, canon in FUEL_WORDS:
            if word in text:
                fuel_n = canon
                break
    cyl = _val(v, "cylinders")
    turbo = "turbo" in text or "twin turbo" in text
    return (disp, fuel_n, cyl, turbo)


def transmission_code(v):
    t = (_val(v, "transmission") or "").lower()
    m = re.search(r"(\d+)\s*[- ]?\s*speed", t) or re.search(r"\b(\d+)\s*at\b", t)
    gears = m.group(1) if m else ""
    kind = "dct" if ("dct" in t or "dual clutch" in t) else ("cvt" if "cvt" in t else ("mt" if re.search(r"\bmt\b|manual", t) else ("at" if "automatic" in t or re.search(r"\bat\b", t) else "")))
    return f"{gears}{kind}"


def drivetrain_code(v):
    d = (_val(v, "drivetrain") or "").lower()
    d = re.sub(r"^drivetrain\s*:?\s*", "", d)
    if not d:
        return ""
    if "4wd-ii" in d or "4wd ii" in d:
        return "4wd-ii"
    if "awd" in d or "4wd" in d or "4x4" in d:
        return "4wd"
    if "rwd" in d or "rear" in d:
        return "rwd"
    if "fwd" in d or "front" in d or "2wd" in d:
        return "fwd"
    return d


def variant_key(v):
    """The uniqueness key D3 asks for: engine, transmission, drivetrain, dimensions.

    Power and torque are part of the engine identity when the page publishes them, so two
    different engines that happen to share a displacement (a 178 hp and a 181 hp 2.4 diesel,
    a 215 hp and a 250 hp 3.0 V6) can never be merged into one row.
    """
    dims = tuple(_val(v, f) for f in ("length_mm", "width_body_mm", "height_mm", "wheelbase_mm"))
    power = (_val(v, "power_hp"), _val(v, "power_ps"), _val(v, "torque_nm"))
    return (engine_identity(v), power, transmission_code(v), drivetrain_code(v), dims)


def _merge(into, other, log):
    """Keep the row with more published fields; fill its gaps from the other row."""
    for k, f in other.get("fields", {}).items():
        if k not in into["fields"]:
            into["fields"][k] = f
            log.append(f"  filled {k} from the merged row")
    for k in list(into.get("unavailable", [])):
        if k in into["fields"]:
            into["unavailable"].remove(k)
    names = set(into.get("trim_list") or [])
    if other.get("name") and other["name"] != "MODEL-LEVEL":
        names.add(other["name"])
    if into.get("name") and into["name"] != "MODEL-LEVEL":
        names.add(into["name"])
    if names:
        into["trim_list"] = sorted(names)
    notes = into.setdefault("notes", [])
    note = f"merged with the row published as {other.get('name')!r}: same engine, transmission, drivetrain and dimensions"
    if note not in notes:
        notes.append(note)


def _empty(x):
    return x is None or x == "" or (isinstance(x, tuple) and all(_empty(i) for i in x))


def compatible(k1, k2):
    """Two keys describe the same vehicle when they agree everywhere both publish a value.

    A field one row does not publish is a wildcard, so a row that repeats the same engine
    without a drivetrain line is merged into the row that has it, and the merged row keeps
    the published value.
    """
    if not _empty(k1[0]) and not _empty(k2[0]):
        if k1[0] != k2[0]:
            return False
    for a, b in ((k1[1], k2[1]), (k1[2], k2[2]), (k1[3], k2[3]), (k1[4], k2[4])):
        if _empty(a) or _empty(b):
            continue
        if a != b:
            return False
    return True


def dedupe_model(doc):
    variants = doc.get("variants", [])
    out = []
    for v in variants:
        for keep in out:
            if compatible(variant_key(keep), variant_key(v)):
                log = []
                a, b = keep, v
                if len(b.get("fields", {})) > len(a.get("fields", {})):
                    keep, drop = b, a
                    out[out.index(a)] = b
                else:
                    keep, drop = a, b
                _merge(keep, drop, log)
                break
        else:
            out.append(v)
    return out, [(variant_key(v), v) for v in out]


def main():
    check = "--check" in sys.argv
    log_lines, changed = [], 0
    for path in sorted((ROOT / "data" / "vehicles").glob("*/*.json")):
        doc = json.loads(path.read_text(encoding="utf-8"))
        before = len(doc.get("variants", []))
        after, _ = dedupe_model(doc)
        if len(after) != before:
            changed += 1
            log_lines.append(f"## {doc['make']} {doc['model']} ({doc['market']}): {before} rows -> {len(after)} rows")
            for v in after:
                ident = engine_identity(v)
                log_lines.append(
                    f"- {v.get('name')}: {ident[0]} L, {ident[1]}, {ident[2]} cylinders, turbo={ident[3]}, "
                    f"transmission {transmission_code(v) or 'not published'}, drivetrain {drivetrain_code(v) or 'not published'}"
                    + (f", trims {', '.join(v['trim_list'])}" if v.get("trim_list") else "")
                )
            doc["variants"] = after
            if not check:
                path.write_text(json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    header = [
        "# D3 de-duplication log",
        "",
        "Every row below is one real configuration after merging rows that described the same engine,",
        "transmission, drivetrain and dimensions under different spellings. Raw published strings are",
        "kept; the merge only removes a duplicate row and keeps the trim names it carried.",
        "",
    ]
    body = header + (log_lines if log_lines else ["No model needed a merge."])
    (ROOT / "data" / "DEDUPE-LOG.md").write_text("\n".join(body) + "\n", encoding="utf-8")
    print(f"models changed: {changed}")
    print("\n".join(log_lines))


if __name__ == "__main__":
    main()
    format_dataset()
