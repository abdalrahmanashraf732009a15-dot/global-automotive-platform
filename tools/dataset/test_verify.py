#!/usr/bin/env python3
"""Negative tests for the provenance check.

`verify.py` is only worth running in CI if it fails when it should. Each case runs it on a
throwaway copy of the tool and of two model files, so the real tree is never touched:

  1. untouched copy passes;
  2. a field with its source_url removed fails with MISSING PROVENANCE;
  3. a field that is neither published nor listed as unavailable / not_recorded fails.

Run: python3 tools/dataset/test_verify.py
"""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SAMPLE = sorted((ROOT / "data" / "vehicles").glob("*/*.json"))[:2]


def run_in_copy(mutate=None) -> subprocess.CompletedProcess:
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        shutil.copytree(ROOT / "tools" / "dataset", tmp / "tools" / "dataset", ignore=shutil.ignore_patterns("__pycache__"))
        for src in SAMPLE:
            dst = tmp / "data" / "vehicles" / src.parent.name / src.name
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy(src, dst)
        if mutate:
            mutate(tmp / "data" / "vehicles" / SAMPLE[0].parent.name / SAMPLE[0].name)
        return subprocess.run([sys.executable, str(tmp / "tools" / "dataset" / "verify.py")], cwd=tmp, capture_output=True, text=True)


def drop_source_url(path: Path) -> None:
    d = json.loads(path.read_text(encoding="utf-8"))
    field = next(iter(d["variants"][0]["fields"]))
    del d["variants"][0]["fields"][field]["source_url"]
    path.write_text(json.dumps(d), encoding="utf-8")


def unaccount_field(path: Path) -> None:
    d = json.loads(path.read_text(encoding="utf-8"))
    v = d["variants"][0]
    listed = v["unavailable"] or v.get("not_recorded", [])
    if v["unavailable"]:
        v["unavailable"] = v["unavailable"][1:]
    else:
        v["not_recorded"] = v["not_recorded"][1:]
    assert listed, "sample variant has nothing to remove; pick another sample"
    path.write_text(json.dumps(d), encoding="utf-8")


def main() -> int:
    failures = []
    r = run_in_copy()
    if r.returncode != 0:
        failures.append(f"untouched copy should pass, exit {r.returncode}: {r.stdout[-300:]}{r.stderr[-300:]}")
    r = run_in_copy(drop_source_url)
    if r.returncode == 0 or "MISSING PROVENANCE" not in r.stdout:
        failures.append(f"a field without source_url must fail with MISSING PROVENANCE, exit {r.returncode}")
    r = run_in_copy(unaccount_field)
    if r.returncode == 0:
        failures.append("a field neither published nor accounted for must fail")
    for f in failures:
        print("FAIL:", f)
    print("test_verify: 3 cases, %d failed" % len(failures))
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
