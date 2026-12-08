#!/usr/bin/env python3
"""Build the database seed from the canonical catalogue in data/vehicles.

The seed file was written by hand for five cars. The catalogue is 35 model files
holding 82 variants, so the seed and the catalogue disagreed about what the
product holds. This reads the dataset and writes the same seed shape for every
model it finds.

What it will not do is invent a value. The seed schema asks for several things
the dataset does not record (a generation code and start year, an engine code,
an aspiration, an emission-free market code, a manufacturer legal name). Each one
is written as null and listed in the vehicle's `gaps`, so the import is honest
about what it could not fill.

    python3 tools/dataset/seed_from_dataset.py            # report only
    python3 tools/dataset/seed_from_dataset.py --write    # write the seed file

`--write` is opt-in because the seeder inserts these rows: three of the gaps are
NOT NULL columns, so the seed cannot be inserted until they are decided.
"""

from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATASET = ROOT / "data" / "vehicles"
SEED = ROOT / "packages" / "db" / "seed" / "vehicles.json"

MAKE_DISPLAY = {"bmw": "BMW", "mg": "MG", "mercedes-benz": "Mercedes-Benz"}

# The seed's engine.fuel is a closed vocabulary; the dataset writes what the
# manufacturer's page printed. Anything outside this map is left null and named
# as a gap rather than coerced.
FUEL = {
    "Petrol": "petrol",
    "Gasoline": "petrol",
    "Gasoline / 95 octane / DIN EN 228": "petrol",
    "Super": "petrol",
    "Premium": "petrol",
    "Diesel": "diesel",
    "Petrol / Electric": "hybrid",
}

ELECTRIFICATION = {"none": "none", "hybrid": "hybrid", "Mild Hybrid": "mild_hybrid"}

# transmission_code is a small closed set the dataset records per variant.
TRANSMISSION_TYPE = {
    "at": "automatic",
    "6at": "automatic",
    "8at": "automatic",
    "10at": "automatic",
    "4at": "automatic",
    "cvt": "cvt",
    "edu": "cvt",
    "dct": "dual_clutch",
    "mt": "manual",
    "5mt": "manual",
    "6mt": "manual",
    "10mt": "manual",
}


def display_make(slug: str) -> str:
    if slug in MAKE_DISPLAY:
        return MAKE_DISPLAY[slug]
    return "-".join(part.capitalize() for part in slug.split("-"))


def slugify(value: str) -> str:
    value = value.lower()
    value = re.sub(r"[^a-z0-9]+", "-", value)
    return value.strip("-")


def value_of(variant: dict, field: str):
    entry = (variant.get("fields") or {}).get(field) or {}
    return entry.get("value")


def number(value):
    return value if isinstance(value, (int, float)) and not isinstance(value, bool) else None


def source_key(publisher: str, url: str) -> str:
    return slugify(publisher.split("(")[0])[:40] or slugify(url)[:40]


def build_vehicle(make_slug: str, model: dict, variant: dict, index: int) -> tuple[dict, dict]:
    gaps: list[str] = []
    brand = display_make(make_slug)
    model_name = model.get("model") or model.get("id")
    model_id = model.get("id") or slugify(model_name)

    market_name = model.get("market") or ""
    market_code = None
    if market_name:
        gaps.append("market.code (the dataset names the market but records no code)")

    generation = None
    gaps.append("generation.code, generation.startYear (the dataset records no generation)")

    fuel_raw = value_of(variant, "fuel_type")
    fuel = FUEL.get(fuel_raw) if isinstance(fuel_raw, str) else None
    if fuel_raw and not fuel:
        gaps.append(f"engine.fuel (dataset value {fuel_raw!r} is outside the seed vocabulary)")

    displacement_l = number(value_of(variant, "displacement_l"))
    engine = {
        "code": None,
        "name": value_of(variant, "engine_description"),
        "layout": None,
        "cylinders": number(value_of(variant, "cylinders")),
        "displacementCc": int(round(displacement_l * 1000)) if displacement_l else None,
        "aspiration": None,
        "fuel": fuel,
    }
    gaps.append("engine.code (the dataset records no engine code)")
    gaps.append("engine.aspiration (the dataset records no aspiration)")

    electrification_raw = value_of(variant, "electrification")
    engine_config = {
        "powerHp": number(value_of(variant, "power_hp")),
        "torqueNm": number(value_of(variant, "torque_nm")),
        "maxRpm": None,
        "electrification": ELECTRIFICATION.get(electrification_raw) if electrification_raw else None,
    }
    if engine_config["maxRpm"] is None:
        gaps.append("engineConfig.maxRpm (the dataset records no max rpm)")

    t_code = value_of(variant, "transmission_code")
    transmission = None
    if t_code:
        t_type = TRANSMISSION_TYPE.get(str(t_code).lower())
        if not t_type:
            gaps.append(f"transmission.type (dataset code {t_code!r} is outside the map)")
        transmission = {
            "code": str(t_code),
            "type": t_type,
            "gears": None,
            "name": value_of(variant, "transmission"),
        }
        gaps.append("transmission.gears (the dataset records no gear count)")
    else:
        gaps.append("transmission (the dataset records none for this variant)")

    d_code = value_of(variant, "drivetrain_code")
    drivetrain = None
    if d_code:
        drivetrain = {
            "code": str(d_code).upper(),
            "name": value_of(variant, "drivetrain"),
        }
    else:
        gaps.append("drivetrain (the dataset records none for this variant)")

    dims = {}
    for field, key in (
        ("length_mm", "lengthMm"),
        ("width_body_mm", "widthMm"),
        ("height_mm", "heightMm"),
        ("wheelbase_mm", "wheelbaseMm"),
    ):
        n = number(value_of(variant, field))
        if n is not None:
            dims[key] = int(n)

    year = number(value_of(variant, "model_year"))
    body = value_of(variant, "body_style")

    vehicle = {
        "key": f"{slugify(make_slug)}-{slugify(model_id)}-{index}",
        "manufacturer": {
            # The dataset names the brand, not the legal entity behind it.
            "name": brand,
            "slug": make_slug,
            "country": None,
        },
        "brand": {"name": brand, "slug": make_slug},
        "model": {
            "name": model_name,
            "slug": f"{slugify(make_slug)}-{slugify(model_id)}",
            "bodyStyle": body,
        },
        "generation": generation,
        "market": {"code": market_code, "name": market_name},
        "modelYear": int(year) if year else None,
        "trim": {"name": variant.get("name"), "code": None},
        "engine": engine,
        "engineConfig": engine_config,
        "transmission": transmission,
        "drivetrain": drivetrain,
        "specs": [],
        "dimensions": dims or None,
        "sourceKeys": [],
        "sourcedFields": None,
        "gaps": gaps,
    }
    gaps.append("manufacturer.name (the dataset names the brand, not the legal entity)")
    gaps.append("manufacturer.country (the dataset records no country)")

    return vehicle, {}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--write", action="store_true", help="write the seed file")
    args = ap.parse_args()

    existing = json.loads(SEED.read_text(encoding="utf-8"))
    sources: dict[str, dict] = dict(existing.get("sources") or {})
    curated = existing.get("vehicles") or []

    vehicles: list[dict] = []
    per_model: dict[str, int] = {}
    for model_path in sorted(DATASET.glob("*/*.json")):
        model = json.loads(model_path.read_text(encoding="utf-8"))
        make_slug = (model.get("make") or model_path.parent.name).lower()
        for key in model.get("sources") or []:
            if isinstance(key, dict) and key.get("url"):
                k = source_key(key.get("publisher") or "", key["url"])
                sources.setdefault(k, {"name": key.get("publisher") or k, "url": key["url"]})
        for index, variant in enumerate(model.get("variants") or []):
            vehicle, _ = build_vehicle(make_slug, model, variant, index)
            vehicles.append(vehicle)
            per_model[f"{make_slug}/{model.get('id')}"] = per_model.get(
                f"{make_slug}/{model.get('id')}", 0
            ) + 1

    print(f"dataset: {len(per_model)} models, {len(vehicles)} variants")
    print(f"curated vehicles kept: {len(curated)}")
    gap_counts: dict[str, int] = {}
    for v in vehicles:
        for g in v["gaps"]:
            gap_counts[g] = gap_counts.get(g, 0) + 1
    print("gaps, by how many variants hit them:")
    for g, n in sorted(gap_counts.items(), key=lambda kv: -kv[1]):
        print(f"  {n:3d}  {g}")

    if not args.write:
        print("dry run: nothing written (pass --write)")
        return 0

    out = dict(existing)
    out["sources"] = sources
    out["vehicles"] = curated + vehicles
    SEED.write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {SEED} with {len(out['vehicles'])} vehicles")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
