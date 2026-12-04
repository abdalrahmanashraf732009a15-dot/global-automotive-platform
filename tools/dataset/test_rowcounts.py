#!/usr/bin/env python3
"""Negative tests for the row-count gate.

`rowcounts.py --check` is only worth running if it fails when the dataset moves
without the baseline moving with it. These cases prove both directions:

  1. an untouched tree passes;
  2. a model file added without a baseline entry fails;
  3. a model file removed without a baseline entry fails.

Each case restores the tree in a `finally`, so a failure here never leaves a
stray model file behind for the next gate to trip over.

Run: python3 tools/dataset/test_rowcounts.py
"""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
GATE = ROOT / "tools" / "dataset" / "rowcounts.py"
BASELINE = ROOT / "data" / "ROW-COUNT-STAGES.json"
VEHICLES = ROOT / "data" / "vehicles"


def run_gate() -> subprocess.CompletedProcess:
    return subprocess.run(
        [sys.executable, str(GATE), "--check"],
        cwd=ROOT,
        capture_output=True,
        text=True,
    )


def sample_model() -> Path:
    files = sorted(VEHICLES.glob("*/*.json"))
    if not files:
        raise SystemExit("no model files to use as a template")
    return files[0]


def baseline_ids() -> set[str]:
    doc = json.loads(BASELINE.read_text())
    return {st.get("id") for st in doc["models"].values()}


def case_clean_tree_passes() -> str:
    proc = run_gate()
    assert proc.returncode == 0, f"clean tree should pass, got {proc.returncode}\n{proc.stdout}{proc.stderr}"
    return "clean tree: --check exits 0"


def case_added_model_fails() -> str:
    src = sample_model()
    probe_dir = VEHICLES / "zzz-probe"
    probe = probe_dir / "probe.json"
    data = json.loads(src.read_text())
    data["id"] = "zzz-probe"
    data["make"] = "zzz"
    data["model"] = "Probe"
    probe_dir.mkdir(exist_ok=True)
    try:
        probe.write_text(json.dumps(data, ensure_ascii=False, indent=2))
        proc = run_gate()
        out = proc.stdout + proc.stderr
        assert proc.returncode != 0, f"added model should fail the gate, got 0\n{out}"
        assert "no baseline entry" in out, f"failure did not name the unlisted model\n{out}"
    finally:
        shutil.rmtree(probe_dir, ignore_errors=True)
    after = run_gate()
    assert after.returncode == 0, "tree did not return to green after removing the probe"
    return "added model: --check exits non-zero and names the model; restored tree exits 0"


def case_removed_model_fails() -> str:
    ids = baseline_ids()
    victim = None
    for path in sorted(VEHICLES.glob("*/*.json")):
        if json.loads(path.read_text()).get("id") in ids:
            victim = path
            break
    if victim is None:
        raise SystemExit("no baseline model file found to remove")
    with tempfile.TemporaryDirectory() as tmp:
        parked = Path(tmp) / victim.name
        try:
            shutil.move(str(victim), str(parked))
            proc = run_gate()
            out = proc.stdout + proc.stderr
            assert proc.returncode != 0, f"removed model should fail the gate, got 0\n{out}"
        finally:
            shutil.move(str(parked), str(victim))
    after = run_gate()
    assert after.returncode == 0, "tree did not return to green after restoring the model"
    return f"removed model ({victim.relative_to(ROOT)}): --check exits non-zero; restored tree exits 0"


def main() -> int:
    cases = (case_clean_tree_passes, case_added_model_fails, case_removed_model_fails)
    failures = 0
    for case in cases:
        try:
            print(f"PASS {case()}")
        except AssertionError as exc:
            failures += 1
            print(f"FAIL {case.__name__}: {exc}")
    print(f"{len(cases) - failures}/{len(cases)} negative-test cases passed")
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
