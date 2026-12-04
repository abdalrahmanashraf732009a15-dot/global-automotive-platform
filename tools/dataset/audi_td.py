"""Audi AG technical data sheet (uploads.audi.com): the German-market sheet, hand-entered.

The sheet is a public official Audi technical data document. Its host serves no robots.txt
(the file is absent, not restricted) and audi.com's own robots.txt disallows only /admin.

The PDF's table arrives with several rows split from their labels, so the fields below are
hand-entered with the evidence text checked against the snapshot, the same as bmw.py and
manual.py. Three dimensions are published as ranges across equipment lines (length, height,
wheelbase); the schema fields are single numbers, so those are left out of the row and the
published ranges are recorded in a note rather than collapsed to one end.
"""
from common import Variant


def parse(lines, url):
    v = Variant("A6 Sedan TFSI quattro 200 kW S tronic", url)
    v.put("engine_description", "Inline 4-cylinder engine", "Inline 4-cylinder engine")
    v.put("cylinders", 4, "Inline 4-cylinder engine")
    v.put("displacement_cc", 1984, "1984 / 82.5 x 92.8 / 10.5", "cc")
    v.put("power_ps", 272, "200 (272) / 5000 – 6500", "PS")
    v.put("power_basis", "engine", "200 (272) / 5000 – 6500")
    v.put("torque_nm", 400, "400 (295.0) / 1600 – 4500", "Nm")
    v.put("torque_basis", "engine", "400 (295.0) / 1600 – 4500")
    v.put("transmission", "7-speed S tronic", "7-speed S tronic")
    v.put("drivetrain", "AWD", "quattro all-wheel drive with ultra technology")
    v.put("acceleration_0_100_kph_s", 5.8, "Acceleration, 0-100 km/h (0-62.1 mph) 5.8", "s")
    v.put("top_speed_kph", 250, "250 (155.3) (governed)", "km/h")
    v.put("fuel_type", "Gasoline / 95 octane / DIN EN 228", "Gasoline / 95 / DIN EN 228")
    v.put("seats", 5, "Unitary steel/aluminum composite construction / 4 / 5")
    v.put("fuel_tank_l", 56, "Fuel tank capacity / optional in l (US gal) 56 (14.8) / -", "L")
    v.put("boot_capacity_l", 452, "452 (16.0)", "l")
    v.put("width_with_mirrors_mm", 2099, "2099 (6.9)", "mm")
    v.put("width_body_mm", 1875, "1875 – 1875 (6.2 – 6.2)", "mm")
    v.notes.append(
        "published as ranges across equipment lines, not recorded as single values: "
        "vehicle length \"4999 – 5003\" mm, vehicle height \"1418 – 1470\" mm, "
        "wheelbase \"2927 – 2932\" mm"
    )
    v.notes.append(
        "power is published as 200 kW (272 PS) plus up to 18 kW (24 PS) MHEV; the PS figure "
        "is recorded, no hp figure is published"
    )
    v.notes.append("top speed is published as governed")
    v.notes.append(
        "unladen weight is published as a detached row (\"1925 / 2000 / 2550\") whose label the "
        "extracted text does not carry, so kerb_weight_kg is left unavailable rather than guessed"
    )
    return [v]
