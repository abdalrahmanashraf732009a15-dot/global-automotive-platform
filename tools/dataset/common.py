"""Shared helpers for the canonical vehicle dataset.

Rule: a field only exists if it was read from a fetched official page. Each field
carries its own source_url, retrieved_at and the exact evidence line it came from.
Anything the page does not publish is listed in `unavailable`, never estimated.

Two columns in the first batch each meant several different measurements (width with
and without mirrors, engine output and combined hybrid output, engine torque and motor
torque). Those are now separate fields, and every power, torque and width value carries
a basis, so two numbers can never be compared across different definitions.
"""
import json
import re
from pathlib import Path

RETRIEVED_AT = "2026-12-04"

FIELDS = [
    "body_style",
    "fuel_type",
    "electrification",
    "displacement_l",
    "displacement_cc",
    "cylinders",
    "engine_description",
    "power_hp",
    "power_basis",
    "power_ps",
    "torque_nm",
    "torque_basis",
    "torque_front_nm",
    "torque_rear_nm",
    "transmission",
    "transmission_code",
    "drivetrain",
    "drivetrain_code",
    "length_mm",
    "width_body_mm",
    "width_with_mirrors_mm",
    "height_mm",
    "wheelbase_mm",
    "fuel_tank_l",
    "seats",
    "fuel_consumption_km_per_l",
    "kerb_weight_kg",
    "boot_capacity_l",
    "acceleration_0_100_kph_s",
    "top_speed_kph",
    "model_year",
    "price_min",
    "price_max",
    "price_currency",
    "tyre_size",
    "wheel_size_in",
    "ground_clearance_mm",
    "battery_kwh",
]

# Plain-language definition per field and basis, written into every variant so a reader
# never compares two numbers that were measured differently.
DEFINITION = {
    "width_body_mm": "body width, excluding mirrors",
    "width_with_mirrors_mm": "overall width including mirrors",
    "power_hp": "engine output",
    "power_ps": "engine output",
    "torque_nm": "engine torque",
    "torque_front_nm": "front axle/motor torque",
    "torque_rear_nm": "rear axle/motor torque",
    "length_mm": "overall length",
    "height_mm": "overall height",
    "wheelbase_mm": "wheelbase",
    "fuel_tank_l": "published tank capacity for that body",
    "price_min": "published price, lowest figure for that variant",
    "price_max": "published price, highest figure for that variant",
    "electrification": "whether the published powertrain includes an electric motor",
    "transmission_code": "controlled value of the published transmission",
    "drivetrain_code": "controlled value of the published drivetrain",
    "tyre_size": "published tyre size for that variant",
    "wheel_size_in": "published wheel (rim) diameter in inches",
    "ground_clearance_mm": "published minimum ground clearance",
    "battery_kwh": "published battery capacity of the electrified variant",
}


def norm(s: str) -> str:
    return re.sub(r"\s+", " ", s).strip()


class Variant:
    def __init__(self, name, url):
        self.name = name
        self.url = url
        self.fields = {}
        self.basis = {}
        self.notes = []

    def put(self, field, value, evidence, unit=None, basis=None):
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
        if basis:
            self.basis[field] = basis

    def measurement_definition(self):
        out = {}
        for k in self.fields:
            base = DEFINITION.get(k)
            if not base:
                continue
            b = self.basis.get(k)
            out[k] = f"{base} ({b})" if b else base
        return out

    def signature(self):
        """What makes two trims the same row: the same field values from the same page."""
        return tuple(sorted((k, str(v["value"])) for k, v in self.fields.items()))

    def as_json(self):
        return {
            "name": self.name,
            "fields": {k: self.fields[k] for k in FIELDS if k in self.fields},
            "unavailable": [f for f in FIELDS if f not in self.fields],
            "measurement_definition": self.measurement_definition(),
            "notes": self.notes,
        }



GUESS_MARKERS = (
    "unnamed",
    "name not shown",
    "names not reliably matched",
    "name matched to spec block by page order",
    "spec block shown on page",
)
SECTION_WORDS = (
    "features",
    "interior",
    "exterior",
    "audio",
    "entertainment",
    "technical",
    "safety",
    "convenience",
    "specs",
)


def is_guess(name: str) -> bool:
    """A name the page did not publish: an unnamed block, a page-order match, or a section header."""
    low = name.lower()
    if any(m in low for m in GUESS_MARKERS):
        return True
    hits = sum(1 for w in SECTION_WORDS if w in low)
    return hits >= 2 or len(name.split()) > 9


def model_level(variants):
    """B4: where the page does not name the trim, the variant is MODEL-LEVEL and nothing else.

    Never invent a grade, and never let a page section header stand in for a trim name.
    """
    for v in variants:
        parts = [p.strip() for p in v.name.split("|")]
        kept = [p for p in parts if p and not is_guess(p)]
        dropped = [p for p in parts if p and is_guess(p)]
        if not kept:
            v.name = "MODEL-LEVEL"
            if dropped:
                v.notes.append("the page does not name this trim; no grade was invented")
        else:
            v.name = " | ".join(kept)
            if dropped:
                v.notes.append(
                    "a page section header or an unnamed block was removed from this name; "
                    "only the trims the page names are listed"
                )
    return variants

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


def collapse_identical(variants):
    """B2: a trim with the same spec block as another trim of the same model adds no row.

    Collapse each identical group into one variant and keep the trim names in the name,
    rather than padding the variant count with rows that differ in nothing.
    """
    groups = {}
    order = []
    for v in variants:
        sig = v.signature()
        if sig not in groups:
            groups[sig] = []
            order.append(sig)
        groups[sig].append(v)
    out = []
    for sig in order:
        vs = groups[sig]
        if len(vs) == 1:
            out.append(vs[0])
            continue
        first = vs[0]
        names = [v.name for v in vs]
        first.name = " | ".join(names)
        first.notes.append(
            f"identical spec block on the source page for {len(names)} trims; "
            f"collapsed into one row with the trim list in the name"
        )
        out.append(first)
    return out

def format_dataset():
    """Run the repo's own formatter over every generated dataset file.

    CI gates on `prettier --check .`, so each generator formats what it wrote
    instead of the repo carrying an ignore rule for generated output.
    """
    import glob
    import shutil
    import subprocess

    base = Path(__file__).resolve().parents[2]
    files = sorted(
        glob.glob(str(base / "data" / "**" / "*.md"), recursive=True)
        + glob.glob(str(base / "data" / "**" / "*.json"), recursive=True)
    )
    npx = shutil.which("npx")
    if not npx:
        print("format: npx not found, run `npx prettier --write data` by hand")
        return
    done = subprocess.run([npx, "--no-install", "prettier", "--write", *files], capture_output=True, text=True)
    if done.returncode != 0:
        print("format: prettier failed, run `npx prettier --write data` by hand")
        print((done.stderr or done.stdout).strip()[:400])
