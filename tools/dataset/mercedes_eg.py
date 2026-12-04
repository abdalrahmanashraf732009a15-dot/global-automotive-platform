"""Mercedes-Benz Egypt (mercedes-benz.com.eg): the model page publishes a full technical data table.

The table is one column per trim ("C 180 - MY26") with a field name and value per row, so the
parser reads the published rows directly. Two published values need a note rather than a
conversion: acceleration is published as 0-62 mph, and the fuel type row says "Premium", which
is the fuel grade the page states.
"""
import re
from common import Variant, num


MARKER = "The technical data of the C-Class Saloon."


def rows(text):
    """Field name -> value, read only from the technical-data table below the marker."""
    if MARKER in text:
        text = text.split(MARKER, 1)[1]
    out = {}
    for line in text.splitlines():
        line = line.strip()
        if not line.startswith("|") or not line.endswith("|"):
            continue
        cells = [c.strip() for c in line.strip("|").split("|")]
        if len(cells) < 2:
            continue
        k, v = cells[0], cells[1]
        if not k or set(k) <= {"-"} or not v or set(v) <= {"-"}:
            continue
        out.setdefault(k, v)
    return out


def parse(lines, url):
    text = "\n".join(lines)
    t = rows(text)
    name = "C 180 - MY26"
    v = Variant(name, url)

    def put(field, key, conv=str, unit=None, basis=None):
        if key in t:
            v.put(field, conv(t[key]), f"{key} {t[key]}", unit, basis)

    put("fuel_type", "Fuel type")
    put("electrification", "Hybrid type")
    put("cylinders", "Cylinder", num)
    put("displacement_cc", "Engine size", lambda s: num(re.sub(r"\s*cc$", "", s)), "cc")
    if "Power" in t:
        v.put("power_hp", num(re.search(r"(\d[\d,]*)\s*hp", t["Power"]).group(1)),
              f"Power {t['Power']}", "hp")
        v.put("power_basis", "engine", f"Power {t['Power']}")
    if "Torque" in t:
        v.put("torque_nm", num(re.sub(r"\s*Nm$", "", t["Torque"])), f"Torque {t['Torque']}", "Nm")
        v.put("torque_basis", "engine", f"Torque {t['Torque']}")
    put("transmission", "Transmission")
    put("transmission_code", "Transmission")
    put("acceleration_0_100_kph_s", "Acceleration (0-62 mph)", lambda s: float(re.sub(r"\s*s$", "", s)), "s")
    put("top_speed_kph", "Top speed", lambda s: num(re.sub(r"\s*km/h$", "", s)), "km/h")
    if "Drive type" in t:
        v.put("drivetrain", {"Rear-wheel drive": "RWD", "Front-wheel drive": "FWD", "All-wheel drive": "AWD"}.get(t["Drive type"], t["Drive type"]), f"Drive type {t['Drive type']}")
    put("length_mm", "Length", lambda s: num(re.sub(r"\s*mm$", "", s)), "mm")
    put("width_with_mirrors_mm", "Width (with mirrors)", lambda s: num(re.sub(r"\s*mm$", "", s)), "mm")
    put("width_body_mm", "Width (without mirrors)", lambda s: num(re.sub(r"\s*mm$", "", s)), "mm")
    put("height_mm", "Height", lambda s: num(re.sub(r"\s*mm$", "", s)), "mm")
    put("boot_capacity_l", "Boot capacity", lambda s: num(re.sub(r"\s*l$", "", s)), "l")
    put("kerb_weight_kg", "Kerb weight (EU)", lambda s: num(re.sub(r"\s*kg$", "", s)), "kg")
    put("seats", "Seats", num)
    put("fuel_tank_l", "Tank capacity (series)", lambda s: num(re.sub(r"\s*[lL]$", "", s)), "L")
    v.notes.append(
        "acceleration is published as 0-62 mph, not 0-100 km/h; recorded as published, not converted"
    )
    return [v]
