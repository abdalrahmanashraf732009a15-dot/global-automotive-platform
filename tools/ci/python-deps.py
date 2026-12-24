#!/usr/bin/env python3
"""Unpack the vendored Python wheels the dataset tooling needs, without pip and without a network.

`tools/dataset/test_export_deterministic.py` builds `data/export/dataset.xlsx` twice and
compares the result with the committed workbook, and `tools/dataset/export.py` needs openpyxl
to build it at all. The quality job used to run `python3 -m pip install openpyxl`: that
reaches the network on every run, and it is not reproducible even when it succeeds, because a
newer openpyxl rewrites the same workbook into a different zip container.

The wheels are committed under `tools/vendor/python/` next to the sha256 digest PyPI
publishes for each one. This script verifies those digests and unpacks the archives into
`.py-deps/`; the CI step puts that directory on PYTHONPATH, so the interpreter imports
exactly the committed bytes. No resolver, no index, no network.

Usage:
    python3 tools/ci/python-deps.py            # verify the digests, then unpack into .py-deps/
    python3 tools/ci/python-deps.py --check    # verify the digests only

Both exit 1 on a digest mismatch, on a wheel that SHA256SUMS does not list, and on a
SHA256SUMS entry with no wheel beside it.
"""

from __future__ import annotations

import hashlib
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
VENDOR = ROOT / "tools" / "vendor" / "python"
SUMS = VENDOR / "SHA256SUMS"
TARGET = ROOT / ".py-deps"


def listed_wheels() -> list[tuple[str, str]]:
    """(sha256, filename) pairs from SHA256SUMS, in the order the file lists them."""
    entries: list[tuple[str, str]] = []
    for line in SUMS.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        digest, _, name = line.partition(" ")
        entries.append((digest, name.strip()))
    return entries


def digest_of(path: Path) -> str:
    hasher = hashlib.sha256()
    with path.open("rb") as handle:
        for block in iter(lambda: handle.read(1 << 20), b""):
            hasher.update(block)
    return hasher.hexdigest()


def verify() -> list[Path]:
    if not SUMS.is_file():
        raise SystemExit(f"missing {SUMS.relative_to(ROOT)}")
    entries = listed_wheels()
    if not entries:
        raise SystemExit(f"{SUMS.relative_to(ROOT)} lists no wheels")

    listed = {name for _, name in entries}
    unlisted = sorted(p.name for p in VENDOR.glob("*.whl") if p.name not in listed)
    if unlisted:
        raise SystemExit(f"wheel(s) not in SHA256SUMS: {', '.join(unlisted)}")

    wheels: list[Path] = []
    for expected, name in entries:
        wheel = VENDOR / name
        if not wheel.is_file():
            raise SystemExit(f"SHA256SUMS lists {name}, which is not in tools/vendor/python")
        actual = digest_of(wheel)
        if actual != expected:
            raise SystemExit(f"{name}: sha256 is {actual}, SHA256SUMS says {expected}")
        wheels.append(wheel)
        print(f"ok  {name}  sha256 {actual}")
    return wheels


def safe_members(archive: zipfile.ZipFile) -> list[zipfile.ZipInfo]:
    root = TARGET.resolve()
    for member in archive.infolist():
        if not (TARGET / member.filename).resolve().is_relative_to(root):
            raise SystemExit(f"{archive.filename}: {member.filename} escapes .py-deps")
    return archive.infolist()


def unpack(wheels: list[Path]) -> None:
    TARGET.mkdir(parents=True, exist_ok=True)
    for wheel in wheels:
        with zipfile.ZipFile(wheel) as archive:
            for member in safe_members(archive):
                archive.extract(member, TARGET)
        print(f"unpacked  {wheel.name}")


def report() -> None:
    installed = []
    for metadata in sorted(TARGET.glob("*.dist-info/METADATA")):
        fields: dict[str, str] = {}
        for line in metadata.read_text(encoding="utf-8", errors="replace").splitlines():
            if not line.strip():
                break
            key, _, value = line.partition(":")
            fields[key.strip()] = value.strip()
        installed.append(f"{fields.get('Name', '?')} {fields.get('Version', '?')}")
    print(f"in {TARGET.relative_to(ROOT)}: {', '.join(installed)}")
    print(f"import it with PYTHONPATH={TARGET.relative_to(ROOT)}")


def main(argv: list[str]) -> int:
    unknown = [a for a in argv if a != "--check"]
    if unknown:
        print(f"unknown argument(s): {' '.join(unknown)}", file=sys.stderr)
        return 2
    wheels = verify()
    if "--check" in argv:
        print("digests verified; nothing unpacked (--check)")
        return 0
    unpack(wheels)
    report()
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
