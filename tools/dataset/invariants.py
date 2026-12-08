"""Dataset invariants the CI gate runs, so a future PR cannot merge a broken dataset.

What this asserts (and nothing else):

  1. every published value carries its own source URL, retrieval date and evidence line,
  2. no value is an empty string or a bare null that was meant to be a number,
  3. the coverage totals match the committed baseline in this file,
  4. every merge in data/vehicles records what it absorbed,
  5. every field name in the data is in the schema (tools/dataset/common.py FIELDS).

Expected totals live here on purpose: a data change that moves them has to update this
file in the same commit, which is the reviewer's cue to look at why.

Usage: python3 tools/dataset/invariants.py
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "dataset"))

from common import FIELDS  # noqa: E402

# Counts of the dataset as it stands. Landing #41 added the three Wave 1 cars (BMW X6,
# Mercedes C-Class, Audi A6 Sedan), one variant each: 32 -> 35 models and 79 -> 82 variants.
# batch-2026-12-08-toyota-egypt adds the Toyota Egypt Corolla 2026 with its four grades,
# Active, Comfort, Smart and Elegance: 35 -> 36 models and 82 -> 86 variants.
# batch-2026-12-08-nissan-uae adds the two Nissan models the Dubai distributor's site
# prices for the UAE, Patrol (11 grades) and X-Trail (7 grades): 36 -> 38 models and
# 86 -> 104 variants.
# batch-2026-12-08-nissan-uae also adds the Kicks (4 grades) from the same site's
# allnewkicks page: 38 -> 39 models and 104 -> 108 variants.
# This is a fixture, not a threshold: it moves with the data, and the checks that matter
# (every value has a source, every field is in the schema, every model has variants) are
# unchanged.
EXPECTED = {
    "models": 39,
    "variants": 108,
    "values_without_source": 0,
}


def main() -> int:
    problems = []
    coverage = json.loads((ROOT / "data" / "export" / "coverage.json").read_text(encoding="utf-8"))
    for key, expected in EXPECTED.items():
        if coverage.get(key) != expected:
            problems.append(f"coverage.{key} = {coverage.get(key)}, expected {expected}")

    if coverage.get("schema_fields") != FIELDS:
        problems.append("coverage.schema_fields does not match FIELDS in tools/dataset/common.py")

    models = sorted((ROOT / "data" / "vehicles").glob("*/*.json"))
    if len(models) != EXPECTED["models"]:
        problems.append(f"{len(models)} model files on disk, expected {EXPECTED['models']}")

    variants = 0
    for path in models:
        doc = json.loads(path.read_text(encoding="utf-8"))
        if not doc.get("variants"):
            problems.append(f"{path.name}: no variants")
        for variant in doc["variants"]:
            variants += 1
            where = f"{doc['make']} {doc['model']} {variant['name']}"
            for field, cell in variant["fields"].items():
                if field not in FIELDS:
                    problems.append(f"{where}: field {field!r} is not in the schema")
                for key in ("source_url", "retrieved_at", "evidence"):
                    if not cell.get(key):
                        problems.append(f"{where} {field}: missing {key}")
                value = cell.get("value")
                if value is None or (isinstance(value, str) and not value.strip()):
                    problems.append(f"{where} {field}: empty value")
            provenance = variant.get("merge_provenance")
            if provenance is not None and not provenance.get("absorbed_rows"):
                problems.append(f"{where}: merge_provenance without absorbed_rows")
    if variants != EXPECTED["variants"]:
        problems.append(f"{variants} variant rows on disk, expected {EXPECTED['variants']}")

    if problems:
        print(f"dataset invariants: {len(problems)} problem(s)")
        for p in problems[:40]:
            print("  " + p)
        return 1
    print(
        f"dataset invariants: ok ({EXPECTED['models']} models, {variants} rows, "
        f"{coverage['values_present']} values, {coverage['values_without_source']} without a source)"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
