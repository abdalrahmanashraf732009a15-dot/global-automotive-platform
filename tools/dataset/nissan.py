"""Parser for Nissan regional sites (Saudi Arabia, Egypt): '## Grade' sections with '- Label' / value pairs."""
import re
from common import Variant, norm


def pairs(sec):
    out = []
    for i, ln in enumerate(sec):
        m = re.match(r"^- (.+?)\s*$", ln)
        if not m:
            continue
        j = i + 1
        while j < len(sec) and not sec[j].strip():
            j += 1
        if j < len(sec) and not sec[j].lstrip().startswith(("-", "#")):
            val = sec[j].strip()
            if val:
                out.append((m.group(1).strip(), val))
    return out


def first_num(s):
    m = re.search(r"\d[\d,]*(?:\.\d+)?", s)
    return m.group(0).replace(",", "") if m else None


def parse(lines, url):
    secs, cur, name = [], None, None
    for ln in lines:
        if ln.startswith("## "):
            name = ln[3:].strip()
            cur = []
            secs.append((name, cur))
        elif cur is not None:
            cur.append(ln)
    out = []
    for name, sec in secs:
        ps = pairs(sec)
        if not any(re.search(r"power", l, re.I) for l, _ in ps):
            continue
        v = Variant(name, url)
        gear = trans = None
        for l, val in ps:
            ev = f"{l} {val}"
            ll = l.lower()
            n = first_num(val)
            if ll == "body type":
                v.put("body_style", val, ev)
            elif ll == "fuel type":
                v.put("fuel_type", val, ev)
            elif ll in ("driven wheels", "wheels driven", "drivetrain"):
                v.put("drivetrain", val, ev)
            elif ll == "transmission type":
                trans = (val, ev)
            elif ll in ("number of gears", "forward gears"):
                gear = (val, ev)
            elif ll in ("type", "engine type"):
                v.put("engine_description", val, ev)
            elif ll.startswith("capacity, l"):
                v.put("displacement_l", float(n), ev, "L")
            elif ll.startswith("engine size") or ll.startswith("engine capacity, cc"):
                v.put("displacement_cc", int(n), ev, "cc")
            elif ll.startswith("no. of cylinders"):
                v.put("cylinders", int(n), ev)
            elif "power" in ll and "hp" in ll:
                combined = "combined" in (ll + " " + val.lower())
                v.put("power_hp", int(n), ev, "hp", basis="combined system output" if combined else "engine output")
                v.put("power_basis", "combined" if combined else "engine", ev)
            elif "power" in ll and "ps" in ll:
                v.put("power_ps", int(n), ev, "PS")
            elif ll.startswith("acceleration 0 - 100"):
                v.put("acceleration_0_100_kph_s", float(n), ev, "s")
            elif ll.startswith("max. speed"):
                v.put("top_speed_kph", int(n), ev, "km/h")
            elif "torque" in ll and "nm" in ll:
                mp = re.search(r"(\d+)\s*/\s*(\d+)\s*N", val)
                if mp:
                    v.put("torque_front_nm", int(mp.group(1)), ev, "Nm", basis="front axle or motor")
                    v.put("torque_rear_nm", int(mp.group(2)), ev, "Nm", basis="rear axle or motor")
                    v.put("torque_basis", "front/rear pair published", ev)
                else:
                    v.put("torque_nm", int(n), ev, "Nm", basis="engine torque")
                    v.put("torque_basis", "engine", ev)
            elif ll.startswith("exterior - overall length") or ll.startswith("overall length"):
                v.put("length_mm", int(n), ev, "mm")
            elif ll.startswith("exterior - overall width") or ll.startswith("overall width"):
                if "mirror" in ll:
                    v.put("width_with_mirrors_mm", int(n), ev, "mm", basis="including mirrors")
                else:
                    v.put("width_body_mm", int(n), ev, "mm", basis="excluding mirrors")
            elif ll.startswith("exterior - overall height") or ll.startswith("overall height"):
                v.put("height_mm", int(n), ev, "mm")
            elif ll.startswith("exterior - wheelbase") or ll.startswith("wheelbase"):
                v.put("wheelbase_mm", int(n), ev, "mm")
            elif ll.startswith("curb weights"):
                v.put("kerb_weight_kg", int(n), ev, "kg")
            elif ll.startswith("city/highway"):
                v.put("fuel_consumption_km_per_l", float(n), ev, "km/L")
            elif ll == "capacities":
                v.put("seats", int(n), ev)
            elif ll.startswith("fuel tank") or ll.startswith("fuel capacity"):
                v.put("fuel_tank_l", int(n), ev, "L")
            elif ll.startswith("seating capacity"):
                v.put("seats", int(n), ev)
            elif ll.startswith("kerb weight"):
                v.put("kerb_weight_kg", int(n), ev, "kg")
            elif ll.startswith("luggage volume"):
                v.put("boot_capacity_l", int(n), ev, "L")
        if trans:
            if gear:
                v.put("transmission", f"{trans[0]}, {gear[0]} gears", trans[1] + " ; " + gear[1])
            else:
                v.put("transmission", trans[0], trans[1])
        out.append(v)
    return out
