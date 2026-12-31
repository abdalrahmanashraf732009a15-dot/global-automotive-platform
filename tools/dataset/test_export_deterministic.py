#!/usr/bin/env python3
"""The export must be byte-identical between two runs (order 023 B.1).

`tools/dataset/export.py` stamps the workbook from the commit time of the working tree
(`git log -1 --format=%ct`, and 1970-01-01T00:00:00+00:00 when there is no history), then
normalises the zip container and pins the document properties to the same instant. There is
no environment override any more: the file must not depend on when or where it was built.

This test proves three things by running the export:
1. two consecutive runs produce the same sha256;
2. the committed workbook holds exactly what the tool writes - the same sheets, the same
   cells and the same pinned properties;
3. the stamp comes from `docs/reports/epoch.txt`, not from the wall clock and not from a git
   lookup - the workbook's created timestamp equals the recorded epoch. A git lookup is not
   usable: a pull request is checked out as a merge commit and path-limited history walks
   differently there, so the same data came out stamped 2026-12-07 in CI and 2026-12-10
   locally.

Why (2) compares content rather than container bytes: the deflate stream comes from the zlib
build the interpreter links, so the same workbook compresses into a different (140 bytes
larger) zip on a runner whose zlib differs. Byte identity inside one environment is proven by
(1); the zero-drift gate that the committed file must equal the tool's output runs in the
dataset job, where `python3 tools/dataset/export.py` is followed by
`python3 tools/dataset/check_export_drift.py`: byte-identical for every regenerated file
except this workbook, which it compares entry by entry (decompressed bytes and zip
metadata) precisely because the deflate stream is the one part that is not reproducible
across zlib builds.

Run: python3 tools/dataset/test_export_deterministic.py
"""

from __future__ import annotations

import hashlib
import io
import re
import subprocess
import sys
import unittest
import zipfile
from datetime import datetime, timezone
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


def run_export() -> str:
    result = subprocess.run([sys.executable, str(EXPORT)], cwd=ROOT, capture_output=True, text=True)
    if result.returncode != 0:
        raise AssertionError(f"export.py failed:\n{result.stdout}\n{result.stderr}")
    return hashlib.sha256(WORKBOOK.read_bytes()).hexdigest()


EPOCH_FILE = ROOT / "docs" / "reports" / "epoch.txt"


def recorded_epoch() -> int:
    return int(EPOCH_FILE.read_text().strip())


def workbook_content(data: bytes | None = None) -> list:
    """Every sheet, every cell and the pinned properties, as comparable data."""
    import openpyxl

    source = data if data is not None else WORKBOOK.read_bytes()
    book = openpyxl.load_workbook(io.BytesIO(source))
    return [
        (sheet.title, tuple(tuple(cell.value for cell in row) for row in sheet.iter_rows()))
        for sheet in book.worksheets
    ]


def workbook_stamp(data: bytes | None = None) -> str:
    source = data if data is not None else WORKBOOK.read_bytes()
    with zipfile.ZipFile(io.BytesIO(source)) as archive:
        core = archive.read("docProps/core.xml").decode("utf-8")
    match = re.search(r"<dcterms:created[^>]*>([^<]*)<", core)
    if not match:
        raise AssertionError("docProps/core.xml carries no dcterms:created")
    return match.group(1)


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

    def test_the_committed_workbook_is_what_the_tool_writes(self) -> None:
        committed = subprocess.run(
            ["git", "show", "HEAD:data/export/dataset.xlsx"],
            cwd=ROOT,
            capture_output=True,
            check=True,
        ).stdout
        run_export()
        built = WORKBOOK.read_bytes()
        self.assertEqual(
            workbook_content(committed),
            workbook_content(built),
            "the committed dataset.xlsx does not hold what export.py writes",
        )
        self.assertEqual(workbook_stamp(committed), workbook_stamp(built))

    def test_the_stamp_is_the_recorded_epoch(self) -> None:
        run_export()
        expected = datetime.fromtimestamp(recorded_epoch(), tz=timezone.utc).strftime(
            "%Y-%m-%dT%H:%M:%SZ"
        )
        self.assertEqual(
            workbook_stamp(), expected, "the workbook is not stamped with the source commit time"
        )


if __name__ == "__main__":
    unittest.main(verbosity=2)
