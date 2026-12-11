#!/usr/bin/env python3
"""Read the two Contactcars spec pages that render client-side and write their records.

The catalog rows for Audi A5 and Audi Q7 came from these pages, but the plain fetch returns
no spec table (the table is rendered in the browser). This script reads the rendered page
text captured through the browser and writes data/vehicles/audi/{a5,q7}.json with the
values the page shows, each with its own evidence line.

Usage: python3 tools/dataset/import_contactcars_pages.py <page-text-file>...
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import FIELDS  # noqa

REPO = Path(__file__).resolve().parents[2]
RETRIEVED = "2026-12-11"

TARGETS = {
    "audi-a5-eg": {
        "url": "https://www.contactcars.com/en/new-cars/audi-a5/f70312b105b3",
        "path": REPO / "data/vehicles/audi/a5.json",
        "model": "A5",
        "variant": "S-Line",
    },
    "audi-q7-eg": {
        "url": "https://www.contactcars.com/en/new-cars/audi-q7/e72c9fc56df0",
        "path": REPO / "data/vehicles/audi/q7.json",
        "model": "Q7",
        "variant": "S-line",
    },
}

# page label -> (field, transform)
KEYS = {
    "Body Style": ("body_style", str),
    "Powertrain Type": ("fuel_type", str),
    "Engine Capacity (CC)": ("displacement_cc", lambda v: int(re.search(r"\d+", v).group())),
    "Cylinders": ("cylinders", lambda v: int(re.search(r"\d+", v).group())),
    "Combined Maximum Power (HP @ RPM)": ("power_hp", lambda v: int(re.search(r"\d+", v).group())),
    "Maximum Power Output (hp)": ("power_hp", lambda v: int(re.search(r"\d+", v).group())),
    "Combined Maximum Torque (N.m @ RPM)": ("torque_nm", lambda v: int(re.search(r"\d+", v).group())),
    "Maximum Torque (Nm)": ("torque_nm", lambda v: int(re.search(r"\d+", v).group())),
    "Transmission Technology": ("transmission", str),
    "Drivetrain Type": ("drivetrain", str),
    "Number of Seats": ("seats", lambda v: int(re.search(r"\d+", v).group())),
    "Rear Trunk Capacity (Liter)": ("boot_capacity_l", lambda v: int(re.search(r"\d+", v).group())),
    "Length (mm)": ("length_mm", lambda v: int(re.search(r"\d+", v).group())),
    "Width (mm)": ("width_body_mm", lambda v: int(re.search(r"\d+", v).group())),
    "Height (mm)": ("height_mm", lambda v: int(re.search(r"\d+", v).group())),
    "Wheelbase (mm)": ("wheelbase_mm", lambda v: int(re.search(r"\d+", v).group())),
    "Ground Clearance (mm)": ("ground_clearance_mm", lambda v: int(re.search(r"\d+", v).group())),
    "Curb Weight (KG)": ("kerb_weight_kg", lambda v: int(re.search(r"\d+", v).group())),
    "Maximum Speed (Km/h)": ("top_speed_kph", lambda v: int(re.search(r"\d+", v).group())),
    "Acceleration (0 - 100 km/h)": ("acceleration_0_100_kph_s", lambda v: float(v.replace("\u066b", ".").replace(",", "."))),
    "Fuel Tank Capacity (Litre)": ("fuel_tank_l", lambda v: int(re.search(r"\d+", v).group())),
    "Front Tire Size": ("tyre_size", lambda v: re.sub(r"\s+", " ", v).strip()),
    "Front Wheel Size": ("wheel_size_in", lambda v: int(re.search(r"\d+", v).group())),
}


def build(text, ident):
    cfg = TARGETS[ident]
    lines = [re.sub(r"\s+", " ", l).strip() for l in text.split("\n")]
    fields = {}
    for i, line in enumerate(lines):
        if line in KEYS and i + 1 < len(lines):
            field, fn = KEYS[line]
            raw = lines[i + 1]
            try:
                value = fn(raw)
            except Exception:
                continue
            if field in fields:
                continue
            entry = {
                "value": value,
                "source_url": cfg["url"],
                "retrieved_at": RETRIEVED,
                "evidence": f"{line} | {raw}",
            }
            if field in ("length_mm", "width_body_mm", "height_mm", "wheelbase_mm", "ground_clearance_mm"):
                entry["unit"] = "mm"
            elif field == "kerb_weight_kg":
                entry["unit"] = "kg"
            elif field == "fuel_tank_l":
                entry["unit"] = "L"
            elif field == "boot_capacity_l":
                entry["unit"] = "L"
            elif field == "power_hp":
                entry["unit"] = "hp"
            elif field == "torque_nm":
                entry["unit"] = "Nm"
            elif field == "top_speed_kph":
                entry["unit"] = "km/h"
            elif field == "acceleration_0_100_kph_s":
                entry["unit"] = "s"
            elif field == "wheel_size_in":
                entry["unit"] = "in"
            fields[field] = entry
    # the page publishes power/torque as combined figures
    if "power_hp" in fields:
        fields["power_basis"] = {"value": "combined", "source_url": cfg["url"], "retrieved_at": RETRIEVED,
                                 "evidence": fields["power_hp"]["evidence"]}
    if "torque_nm" in fields:
        fields["torque_basis"] = {"value": "combined", "source_url": cfg["url"], "retrieved_at": RETRIEVED,
                                  "evidence": fields["torque_nm"]["evidence"]}
    missing = [f for f in FIELDS if f not in fields]
    rec = {
        "id": cfg["path"].stem,
        "make": "audi",
        "model": cfg["model"],
        "market": "Egypt",
        "sources": [{
            "url": cfg["url"],
            "retrieved_at": RETRIEVED,
            "publisher": "Contactcars (مرجع سوق مستقل)",
            "publisher_type": "independent market reference (not an official source); spec table read in the browser because the page renders it client-side",
        }],
        "variants": [{"name": cfg["variant"], "fields": fields, "unavailable": [], "not_recorded": missing}],
    }
    cfg["path"].write_text(json.dumps(rec, ensure_ascii=False, indent=2) + "\n")
    return len(fields)


if __name__ == "__main__":
    for arg in sys.argv[1:]:
        p = Path(arg)
        ident = p.stem.replace(".clean", "")
        if ident not in TARGETS:
            print("skip", arg)
            continue
        n = build(p.read_text(errors="ignore"), ident)
        print(ident, "fields", n)
