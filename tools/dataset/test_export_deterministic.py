#!/usr/bin/env python3
"""The export must be byte-identical between two runs (order 015 B.1).

`tools/dataset/export.py` stamps the workbook from SOURCE_DATE_EPOCH, or from the commit
time of the working tree, and then normalises the zip container, so the same checkout
always produces the same bytes. This test proves it by running the export twice and
comparing the sha256 of `data/export/dataset.xlsx`; it also checks that
SOURCE_DATE_EPOCH is honoured, because a stamp that ignores it would make the file depend
on when it was built again.

Run: python3 tools/dataset/test_export_deterministic.py
"""

from __future__ import annotations

import hashlib
import os
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
EXPORT = ROOT / "tools" / "dataset" / "export.py"
WORKBOOK = ROOT / "data" / "export" / "dataset.xlsx"


def workbook_builder_available() -> bool:
    try:
        import openpyxl  # noqa: F401
    except ImportError:
        return False
    return True


def run_export(env_extra: dict[str, str] | None = None) -> str:
    env = {**os.environ, **(env_extra or {})}
    env.pop("SOURCE_DATE_EPOCH", None)
    if env_extra:
        env.update(env_extra)
    result = subprocess.run([sys.executable, str(EXPORT)], cwd=ROOT, env=env, capture_output=True, text=True)
    if result.returncode != 0:
        raise AssertionError(f"export.py failed:\n{result.stdout}\n{result.stderr}")
    return hashlib.sha256(WORKBOOK.read_bytes()).hexdigest()


class ExportDeterminism(unittest.TestCase):
    def setUp(self) -> None:
        if not workbook_builder_available():
            raise unittest.SkipTest(
                "openpyxl is not installed, so export.py cannot build the workbook and there "
                "is nothing to compare; install openpyxl to run this test"
            )

    def test_two_runs_produce_the_same_bytes(self) -> None:
        first = run_export()
        second = run_export()
        self.assertEqual(first, second, "two export runs produced different workbooks")

    def test_source_date_epoch_is_honoured(self) -> None:
        pinned = run_export({"SOURCE_DATE_EPOCH": "1700000000"})
        again = run_export({"SOURCE_DATE_EPOCH": "1700000000"})
        self.assertEqual(pinned, again, "the same SOURCE_DATE_EPOCH gave two different workbooks")
        default = run_export()
        self.assertNotEqual(
            pinned,
            default,
            "SOURCE_DATE_EPOCH was ignored: the pinned build matched the default build",
        )


if __name__ == "__main__":
    unittest.main(verbosity=2)
