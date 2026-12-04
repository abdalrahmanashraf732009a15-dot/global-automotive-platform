"""Parser for Toyota Saudi Arabia (ALJ) full-specs pages."""
import re
from common import Variant, num, norm

BUL = re.compile(r"^\s*-\s+(.*\S)\s*$")


def groups(lines):
    """Yield (heading, [bullet lines]) for each contiguous bullet group."""
    out, cur, heading, last_text = [], [], None, None
    for ln in lines + [""]:
        m = BUL.match(ln)
        if m:
            cur.append(m.group(1))
            continue
        if cur:
            out.append((heading, cur))
            cur = []
        t = ln.strip()
        if t and not t.startswith("Technical Features") and not t.startswith("Exterior"):
            heading = t.lstrip("# ").strip()
    return out


def parse(lines, url):
    variants = []
    unnamed = 0
    last_heading = None
    for heading, grp in groups(lines):
        if not any(re.match(r"Engine\s*:", g) for g in grp):
            continue
        name = heading
        if re.search(r"full specs", heading or "", re.I) or not heading or heading == last_heading:
            unnamed += 1
            name = f"unnamed trim {unnamed} (name not shown on page)"
        else:
            last_heading = heading
        v = Variant(name, url)
        for g in grp:
            low = g.lower()
            if re.match(r"engine\s*:", low):
                v.put("engine_description", re.sub(r"^Engine\s*:\s*", "", norm(g.split(":", 1)[1])), g)
                m = re.search(r"(\d\.\d)\s*L", g, re.I)
                if m:
                    v.put("displacement_l", float(m.group(1)), g, "L")
                m = re.search(r"(\d)[- ]?cyl", g, re.I)
                if m:
                    v.put("cylinders", int(m.group(1)), g)
                m = re.search(r"\b(petrol|gasoline|diesel)\b", g, re.I)
                if m:
                    v.put("fuel_type", m.group(1).capitalize(), g)
                m = re.search(r"(\d+)\s*HP", g)
                if m:
                    v.put("power_hp", int(m.group(1)), g, "hp")
                m = re.search(r"(\d+)\s*Nm", g)
                if m:
                    v.put("torque_nm", int(m.group(1)), g, "Nm")
            elif re.match(r"max (output|power)", low):
                m = re.search(r"(\d+)\s*HP", g) or (
                    re.search(r"\(hp\)\s*:\s*(\d+)", g, re.I)
                )
                if m:
                    combined = "combined" in low
                    v.put("power_hp", int(m.group(1)), g, "hp", basis="combined system output" if combined else "engine output")
                    v.put("power_basis", "combined" if combined else "engine", g)
            elif re.match(r"(max )?torque", low):
                mp = re.search(r"\((\d+)\s*/\s*(\d+)\s*N\.?M\)", g, re.I)
                if mp:
                    v.put("torque_front_nm", int(mp.group(1)), g, "Nm", basis="front axle or motor")
                    v.put("torque_rear_nm", int(mp.group(2)), g, "Nm", basis="rear axle or motor")
                    v.put("torque_basis", "front/rear pair published", g)
                else:
                    m = re.search(r"(\d+)\s*N\.?M", g, re.I)
                    if m:
                        v.put("torque_nm", int(m.group(1)), g, "Nm", basis="engine torque")
                        v.put("torque_basis", "engine", g)
            elif low.startswith("transmission"):
                v.put("transmission", norm(g.split(":", 1)[1]), g)
            elif "transmission" in low and not low.startswith("transmission"):
                v.put("transmission", norm(g), g)
            elif low.startswith("drive train"):
                v.put("drivetrain", norm(g.split(":", 1)[1]), g)
            elif "wheel drive" in low and "(4x" in low:
                v.put("drivetrain", norm(g), g)
            elif low.startswith("dimensions"):
                m = re.search(r"(\d{4})\s*-\s*(\d{4})\s*-\s*(\d{4})", g)
                if m:
                    v.put("length_mm", int(m.group(1)), g, "mm")
                    v.put("width_body_mm", int(m.group(2)), g, "mm", basis="excluding mirrors")
                    v.put("height_mm", int(m.group(3)), g, "mm")
            elif low.startswith("fuel tank"):
                m = re.search(r"(\d+)\s*(?:L\b|Liter|Litre)", g, re.I) or re.search(
                    r"\(Liter\)\s*:\s*(\d+)", g, re.I
                )
                if m:
                    v.put("fuel_tank_l", int(m.group(1)), g, "L")
            elif low.startswith("fuel consumption") or low.startswith("fuel economy"):
                m = re.search(r"([\d.]+)\s*km\s*/\s*l", g, re.I)
                if m:
                    v.put("fuel_consumption_km_per_l", float(m.group(1)), g, "km/L")
            elif "passengers" in low and "including driver" in low:
                m = re.search(r"(\d+)\s*Passengers", g, re.I)
                if m:
                    v.put("seats", int(m.group(1)), g)
            elif low.startswith("curb weight") or low.startswith("kerb weight"):
                m = re.search(r"(\d{3,4})", g)
                if m and "kg" in low:
                    v.put("kerb_weight_kg", int(m.group(1)), g, "kg")
        variants.append(v)
    return variants
