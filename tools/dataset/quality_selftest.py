"""Self-test for tools/dataset/quality.py: every check must fire on a fixture that breaks it.

A checker that silently stops checking is worse than no checker, so each class is exercised
against a synthetic dataset built in a temporary directory, and the real dataset is only
read at the end (which proves the checker runs on it without crashing).

Usage: python3 tools/dataset/quality_selftest.py
"""
from __future__ import annotations

import json
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
QUALITY = HERE / "quality.py"
FIELDS = json.loads((HERE.parents[1] / "data" / "schema" / "fields.json").read_text())["fields"]


def cell(value, unit=None, evidence="printed on the page"):
    c = {"value": value, "source_url": "https://example.test/spec", "retrieved_at": "2026-12-07", "evidence": evidence}
    if unit:
        c["unit"] = unit
    return c


def model(make, name, market, variants):
    return {"id": name.lower().replace(" ", "-"), "make": make, "model": name, "market": market,
            "sources": [{"url": "https://example.test/spec", "retrieved_at": "2026-12-07", "publisher": "test"}],
            "variants": variants}


def row(name, fields):
    return {"name": name, "fields": fields, "unavailable": [f for f in FIELDS if f not in fields]}


def run(root: Path):
    out = subprocess.run([sys.executable, str(QUALITY), "--root", str(root), "--json"],
                         capture_output=True, text=True)
    return json.loads(out.stdout or "[]"), out.returncode


CASES = {
    "power-ps-hp-disagree": row("A", {"power_ps": cell(300, "PS"), "power_hp": cell(300, "hp")}),
    "displacement-l-cc-disagree": row("A", {"displacement_l": cell(2.0, "L"), "displacement_cc": cell(1500, "cc")}),
    "price-range-inverted": row("A", {"price_min": cell(200000), "price_max": cell(100000), "price_currency": cell("EGP")}),
    "drivetrain-code-not-controlled": row("A", {"drivetrain": cell("4WD-II"), "drivetrain_code": cell("4WD-II")}),
    "unit-not-recognised": row("A", {"length_mm": cell(4700, "cm")}),
    "model-year-out-of-range": row("A", {"model_year": cell(1899)}),
    "price-without-currency": row("A", {"price_min": cell(100)}),
    "field-both-value-and-unavailable": {"name": "A", "fields": {"seats": cell(5)}, "unavailable": ["seats"]},
}


def main() -> int:
    problems = []
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        (root / "data" / "vehicles" / "testmake").mkdir(parents=True)
        # one file per case so each finding names its own row
        for kind, r in CASES.items():
            (root / "data" / "vehicles" / "testmake" / f"{kind}.json").write_text(
                json.dumps(model("testmake", kind, "Egypt", [r])))
        # a name collision: two MODEL-LEVEL rows with different values
        (root / "data" / "vehicles" / "testmake" / "collision.json").write_text(json.dumps(
            model("testmake", "Collision", "Egypt", [
                row("MODEL-LEVEL", {"seats": cell(5)}),
                row("MODEL-LEVEL", {"top_speed_kph": cell(200, "km/h")}),
            ])))
        # a true duplicate: two rows with the same name and the same values
        (root / "data" / "vehicles" / "testmake" / "dupe.json").write_text(json.dumps(
            model("testmake", "Dupe", "Egypt", [
                row("Base", {"seats": cell(5)}),
                row("Base", {"seats": cell(5)}),
            ])))
        found, rc = run(root)
        kinds = {f["kind"] for f in found}
        for kind in CASES:
            if kind not in kinds:
                problems.append(f"check {kind} did not fire on its own fixture")
        for kind in ("row-name-collision", "duplicate-row"):
            if kind not in kinds:
                problems.append(f"check {kind} did not fire")
        if rc == 0:
            problems.append("exit code was 0 with findings present")

    # the real dataset must run without an exception, whatever it reports
    out = subprocess.run([sys.executable, str(QUALITY), "--quiet"], capture_output=True, text=True)
    if "Traceback" in out.stderr:
        problems.append("quality.py crashed on the real dataset:\n" + out.stderr[-800:])

    if problems:
        print(f"quality self-test: {len(problems)} problem(s)")
        for p in problems:
            print("  - " + p)
        return 1
    print(f"quality self-test: ok ({len(CASES)} error classes + name collision + duplicate + clean exit)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
