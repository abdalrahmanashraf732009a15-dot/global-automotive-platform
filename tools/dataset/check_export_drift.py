#!/usr/bin/env python3
"""Zero-drift gate for `python3 tools/dataset/export.py` (dataset CI job).

Every regenerated file under data/ must be byte-identical to the committed
one, with one documented exception: data/export/dataset.xlsx. Its zip
container is normalised (entry order, timestamps, attributes, pinned core
properties), but the deflate stream itself comes from the zlib build the
interpreter links, so the same workbook compresses into different bytes on
a runner whose zlib differs from the machine that committed it. Comparing
container bytes therefore fails on content that is identical.

So the workbook is compared at the level that is actually reproducible:
same entries in the same order, same decompressed bytes per entry, same
zip metadata (timestamp, external attributes, create system, compression
type). A content change still fails; only the deflate encoding may differ.

Run after export.py: python3 tools/dataset/check_export_drift.py
"""
from __future__ import annotations

import io
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WORKBOOK = "data/export/dataset.xlsx"


def workbook_signature(data: bytes) -> list:
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        return [
            (
                info.filename,
                info.date_time,
                info.external_attr,
                info.create_system,
                info.compress_type,
                archive.read(info.filename),
            )
            for info in archive.infolist()
        ]


def main() -> int:
    status = subprocess.run(
        ["git", "status", "--porcelain", "--", "data"],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=True,
    ).stdout
    drift = [line for line in status.splitlines() if line[3:] != WORKBOOK]
    if drift:
        print("the dataset tools do not reproduce the committed files:")
        print("\n".join(drift))
        return 1

    committed = subprocess.run(
        ["git", "show", f"HEAD:{WORKBOOK}"],
        cwd=ROOT,
        capture_output=True,
        check=True,
    ).stdout
    regenerated = (ROOT / WORKBOOK).read_bytes()
    if committed == regenerated:
        print("export drift: none (workbook byte-identical)")
        return 0
    if workbook_signature(committed) != workbook_signature(regenerated):
        print(f"{WORKBOOK}: regenerated workbook content differs from the committed one")
        return 1
    print(
        "export drift: none (workbook entries identical; "
        "container bytes differ only in the zlib deflate stream)"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
