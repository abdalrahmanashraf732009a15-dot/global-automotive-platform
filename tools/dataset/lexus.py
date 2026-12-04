"""Parser for Lexus Saudi Arabia full-specs: grade headings then 'Label : value' lines."""
import re
from common import Variant


def parse(lines, url):
    out, v = [], None
    nz = [l.strip() for l in lines if l.strip()]
    heads = {i for i, l in enumerate(nz) if re.match(r"^(LX|ES|RX) [0-9]{3}h?( [A-Za-z+]+)*$", l)}
    for i, t in enumerate(nz):
        if i in heads:
            v = Variant(t, url)
            out.append(v)
            continue
        if v is None or " : " not in t:
            continue
        label, val = [x.strip() for x in t.split(" : ", 1)]
        ll = label.lower()
        n = re.search(r"[\d,]+(?:\.\d+)?", val)
        n = n.group(0).replace(",", "") if n else None
        if ll == "engine":
            v.put("engine_description", val, t)
        elif ll == "engine size" and n:
            v.put("displacement_l", float(n), t, "L")
        elif ll == "horsepower" and n:
            v.put("power_hp", int(n), t, "hp")
        elif ll == "torque" and n:
            v.put("torque_nm", int(n), t, "Nm")
        elif ll == "top speed" and n:
            v.put("top_speed_kph", int(n), t, "km/h")
        elif ll == "fuel economy combined" and n:
            v.put("fuel_consumption_km_per_l", float(n), t, "km/L")
        elif ll == "drivetrain":
            v.put("drivetrain", val, t)
        elif ll == "transmission":
            v.put("transmission", val, t)
        elif ll == "body style":
            v.put("body_style", val, t)
        elif ll.startswith("seating capacity") and n:
            v.put("seats", int(n), t)
        elif ll.startswith("cargo capacity") and n:
            v.put("boot_capacity_l", float(n) if "." in n else int(n), t, "L")
        elif ll.startswith("fuel tank capacity") and n:
            v.put("fuel_tank_l", float(n) if "." in n else int(n), t, "L")
        elif ll == "length (mm)" and n:
            v.put("length_mm", int(n), t, "mm")
        elif ll == "width (mm)" and n:
            v.put("width_body_mm", int(n), t, "mm", basis="excluding mirrors")
        elif ll == "height (mm)" and n:
            v.put("height_mm", int(n), t, "mm")
        elif ll == "wheelbase (mm)" and n:
            v.put("wheelbase_mm", int(n), t, "mm")
    return out
