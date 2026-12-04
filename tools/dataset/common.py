"""Shared helpers for the canonical vehicle dataset.

Rule: a field only exists if it was read from a fetched official page. Each field
carries its own source_url, retrieved_at and the exact evidence line it came from.
Anything the page does not publish is listed in `unavailable`, never estimated.
"""
import json
import re
from pathlib import Path

RETRIEVED_AT = "2026-12-04"

FIELDS = [
    "body_style",
    "fuel_type",
    "displacement_l",
    "displacement_cc",
    "cylinders",
    "engine_description",
    "power_hp",
    "power_ps",
    "torque_nm",
    "transmission",
    "drivetrain",
    "length_mm",
    "width_mm",
    "height_mm",
    "wheelbase_mm",
    "fuel_tank_l",
    "seats",
    "fuel_consumption_km_per_l",
    "kerb_weight_kg",
    "boot_capacity_l",
    "acceleration_0_100_kph_s",
    "top_speed_kph",
]


def norm(s: str) -> str:
    return re.sub(r"\s+", " ", s).strip()


class Variant:
    def __init__(self, name, url):
        self.name = name
        self.url = url
        self.fields = {}

    def put(self, field, value, evidence, unit=None):
        """Record a field. Evidence must be the exact text read from the page."""
        assert field in FIELDS, field
        if field in self.fields or value is None:
            return
        entry = {
            "value": value,
            "source_url": self.url,
            "retrieved_at": RETRIEVED_AT,
            "evidence": norm(evidence),
        }
        if unit:
            entry["unit"] = unit
        self.fields[field] = entry

    def as_json(self):
        return {
            "name": self.name,
            "fields": {k: self.fields[k] for k in FIELDS if k in self.fields},
            "unavailable": [f for f in FIELDS if f not in self.fields],
        }


def read_snapshot(snapdir, key):
    p = Path(snapdir) / f"{key}.txt"
    lines = p.read_text(encoding="utf-8").splitlines()
    return lines


def write_model(root, make, model_id, doc):
    d = Path(root) / "data" / "vehicles" / make
    d.mkdir(parents=True, exist_ok=True)
    (d / f"{model_id}.json").write_text(
        json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )


def num(s):
    return int(s.replace(",", ""))
