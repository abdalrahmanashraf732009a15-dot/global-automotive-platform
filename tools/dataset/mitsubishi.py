"""Parser for Mitsubishi Saudi Arabia model pages: grade tabs then spec bullet blocks in tab order."""
import re
from common import Variant, norm

BUL = re.compile(r"^\s*-\s+(.*\S)\s*$")


def parse(lines, url):
    heads, groups, cur = [], [], []
    for ln in lines + [""]:
        m = BUL.match(ln)
        if m:
            cur.append(m.group(1))
            continue
        if cur:
            if any(re.match(r"Engine\b", g) for g in cur) and any(re.match(r"Max", g, re.I) for g in cur):
                groups.append(cur)
            cur = []
        t = ln.strip()
        if t.startswith("### ") and re.search(r"(20\d\d|\bAT\b|\bMT\b|Seater|7S|5S)", t) and not groups:
            heads.append(t[4:].strip())
    # the page repeats the grade list further down; keep first occurrence of each
    seen, uniq = set(), []
    for h in heads:
        if h not in seen:
            seen.add(h)
            uniq.append(h)
    out = []
    for i, g in enumerate(groups):
        if len(uniq) == len(groups):
            name = uniq[i] + " (name matched to spec block by page order)"
        else:
            name = f"unnamed grade {i+1} (names not reliably matched on page)"
        v = Variant(name, url)
        for b in g:
            low = b.lower()
            if re.match(r"engine\b", low) and "engine_description" not in v.fields:
                v.put("engine_description", re.sub(r"^Engine( Capacity| Displacement)?:?\s*", "", b), b)
                m = re.search(r"(\d\.\d)\s*L", b)
                if m:
                    v.put("displacement_l", float(m.group(1)), b, "L")
                m = re.search(r"(\d+)[- ]?Cylinder", b, re.I) or re.search(r"\bV(\d)\b", b)
                if m:
                    v.put("cylinders", int(m.group(1)), b)
                m = re.search(r"\((Petrol|Diesel)\)", b, re.I)
                if m:
                    v.put("fuel_type", m.group(1).capitalize(), b)
            elif re.match(r"max(imum)? power", low):
                m = re.search(r"(\d+)\s*hp", b, re.I)
                if m:
                    v.put("power_hp", int(m.group(1)), b, "hp")
            elif re.match(r"max(imum)? torque", low):
                m = re.search(r"(\d+)\s*N\W?m", b, re.I)
                if m:
                    v.put("torque_nm", int(m.group(1)), b, "Nm")
            elif low.startswith("transmission"):
                v.put("transmission", re.sub(r"^Transmission:?\s*", "", b), b)
            elif "4wd" in low and "drivetrain" not in v.fields and len(b) < 40:
                v.put("drivetrain", b, b)
            elif low.startswith("fuel tank"):
                m = re.search(r"(\d+)\s*L\b", b)
                if m:
                    v.put("fuel_tank_l", int(m.group(1)), b, "L")
            elif low.startswith("fuel consumption"):
                m = re.search(r"(\d+(?:[.,]\d+)?)\s*KM/L", b, re.I)
                if m:
                    # the page prints "10.3 km/L" three times and "10,3 km/L" once; a comma is a
                    # decimal separator here, not a thousands separator, so it must not split the number
                    v.put("fuel_consumption_km_per_l", float(m.group(1).replace(",", ".")), b, "km/L")
            elif low.startswith("dimension"):
                m = re.search(r"([\d,]{4,5})\s*L\s*-\s*([\d,]{4,5})\s*W\s*-\s*([\d,]{4,5})\s*H", b)
                if m:
                    for f, g in zip(("length_mm", "width_body_mm", "height_mm"), m.groups()):
                        v.put(f, int(g.replace(",", "")), b, "mm",
                              basis="excluding mirrors" if f == "width_body_mm" else None)
            elif low.startswith("wheelbase"):
                m = re.search(r"([\d,]{4,5})", b)
                if m:
                    v.put("wheelbase_mm", int(m.group(1).replace(",", "")), b, "mm")
            elif re.match(r"(seating|number of seats|seats)", low):
                m = re.search(r"(\d+)", b)
                if m:
                    v.put("seats", int(m.group(1)), b)
        out.append(v)
    return out
