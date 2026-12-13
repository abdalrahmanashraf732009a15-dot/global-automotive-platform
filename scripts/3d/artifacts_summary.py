#!/usr/bin/env python3
"""artifacts_summary.py - the verifiable record of one optimizer run.

Turns a directory of optimized GLBs plus the source models into one JSON file
that a reviewer can check from outside: sizes, sha256 of both sides, the share of
the file that is embedded images, and whether the run reached the reduction that
is actually possible without touching those images.

    python3 scripts/3d/artifacts_summary.py \\
        --optimized-dir /tmp/out \\
        --run-url https://github.com/OWNER/REPO/actions/runs/123 \\
        --blender-version 5.3.1 \\
        --out docs/reports/wp7-artifacts-summary.json

The metric, per file:

    reduction_pct      = (1 - size_after / size_before) * 100
    images_size        = bytes of the embedded images in the SOURCE file
    geometry_size      = size_before - images_size (geometry, JSON, everything else)
    reduction_possible = (geometry_size * 0.5) / size_before
    meets_target       = reduction_pct >= reduction_possible * 0.9

``--check`` exits 3 when any model misses the target, so a CI job can gate on it.

Nothing here writes to a GLB; it only reads them and writes the JSON.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import struct
import sys

GLB_MAGIC = 0x46546C67

MODELS = ("coupe", "suv", "test_sport_001", "test_suv_001")
LODS = ("high", "medium", "low")


def read_glb_json(path):
    with open(path, "rb") as fh:
        data = fh.read()
    if len(data) < 20:
        raise ValueError(f"{path} is too short to be a GLB")
    magic, _version, _total = struct.unpack("<III", data[:12])
    if magic != GLB_MAGIC:
        raise ValueError(f"{path} is not a GLB")
    json_len = struct.unpack("<I", data[12:16])[0]
    return json.loads(data[20 : 20 + json_len])


def images_size(path):
    """Bytes of the images embedded in the GLB, from its own bufferViews."""
    doc = read_glb_json(path)
    total = 0
    for image in doc.get("images", []):
        view = image.get("bufferView")
        if view is None:
            continue  # an external file, not part of this GLB's bytes
        total += doc["bufferViews"][view]["byteLength"]
    return total


def sha256(path):
    digest = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def measure(source, optimized):
    size_before = os.path.getsize(source)
    size_after = os.path.getsize(optimized)
    image_bytes = images_size(source)
    geometry_bytes = size_before - image_bytes
    reduction = (1 - size_after / size_before) * 100 if size_before else 0.0
    possible = (geometry_bytes * 0.5) / size_before * 100 if size_before else 0.0
    return {
        "size_before": size_before,
        "size_after": size_after,
        "sha256_before": sha256(source),
        "sha256_after": sha256(optimized),
        "reduction_pct": round(reduction, 2),
        "images_size": image_bytes,
        "geometry_size": geometry_bytes,
        "reduction_possible": round(possible, 2),
        "meets_target": reduction >= possible * 0.9,
    }


def load_expectations(path):
    """size_after recorded in a previous summary, keyed by "<model>.<lod>"."""
    with open(path, encoding="utf-8") as fh:
        doc = json.load(fh)
    expected = {}
    for model in doc.get("models", []):
        for lod in model.get("lods", []):
            expected[f"{model['name']}.{lod['lod']}"] = lod["size_after"]
    return expected


def main(argv):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", default="apps/web/public/models")
    parser.add_argument("--optimized-dir", required=True)
    parser.add_argument("--run-url", default="")
    parser.add_argument("--run-id", default="")
    parser.add_argument("--blender-version", required=True)
    parser.add_argument("--generated-at", default="")
    parser.add_argument("--out", required=True)
    parser.add_argument("--expect", default="")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args(argv)

    missing = []
    models = []
    for name in MODELS:
        lods = []
        for lod in LODS:
            source = os.path.join(args.source_dir, f"{name}.{lod}.glb")
            optimized = os.path.join(args.optimized_dir, f"{name}.{lod}-optimized.glb")
            if not os.path.isfile(optimized):
                missing.append(optimized)
                continue
            entry = {"lod": lod, "file": f"{name}.{lod}.glb"}
            entry.update(measure(source, optimized))
            lods.append(entry)
        if not lods:
            continue
        head = next((e for e in lods if e["lod"] == "high"), lods[0])
        model = {
            "name": name,
            "file": head["file"],
            "size_before": head["size_before"],
            "size_after": head["size_after"],
            "sha256_before": head["sha256_before"],
            "sha256_after": head["sha256_after"],
            "reduction_pct": head["reduction_pct"],
            "images_size": head["images_size"],
            "geometry_size": head["geometry_size"],
            "reduction_possible": head["reduction_possible"],
            "meets_target": head["meets_target"],
            "lods": lods,
        }
        models.append(model)

    if missing:
        print("artifacts_summary: missing optimized files:", file=sys.stderr)
        for path in missing:
            print(f"  {path}", file=sys.stderr)
        return 2

    summary = {
        "generated_at": args.generated_at,
        "blender_version": args.blender_version,
        "run_id": args.run_id,
        "artifacts_url": args.run_url,
        "metric": {
            "reduction_pct": "(1 - size_after / size_before) * 100",
            "images_size": "embedded image bytes in the source GLB",
            "geometry_size": "size_before - images_size",
            "reduction_possible": "(geometry_size * 0.5) / size_before * 100",
            "target": "reduction_pct >= reduction_possible * 0.9",
            "headline_lod": "high; every LOD is listed under each model",
        },
        "models": models,
    }

    with open(args.out, "w", encoding="utf-8") as fh:
        json.dump(summary, fh, indent=2, ensure_ascii=False, sort_keys=False)
        fh.write("\n")

    width = max(len(m["name"]) for m in models) if models else 8
    print(f"{'model':{width}s} {'before':>9s} {'after':>9s} {'reduction':>9s} {'possible':>9s} {'target':>7s}")
    for m in models:
        print(
            f"{m['name']:{width}s} {m['size_before']:9d} {m['size_after']:9d} "
            f"{m['reduction_pct']:8.2f}% {m['reduction_possible']:8.2f}% "
            f"{'ok' if m['meets_target'] else 'MISS':>7s}"
        )

    if args.check:
        missed = [m["name"] for m in models if not m["meets_target"]]
        if missed:
            print(
                "artifacts_summary: target missed for " + ", ".join(missed),
                file=sys.stderr,
            )
            return 3

    if args.expect:
        expected = load_expectations(args.expect)
        oversized = []
        for model in models:
            for lod in model["lods"]:
                key = f"{model['name']}.{lod['lod']}"
                want = expected.get(key)
                if want is None:
                    print(f"artifacts_summary: {key} has no recorded size to compare against", file=sys.stderr)
                    oversized.append(key)
                    continue
                limit = int(want * 1.01) + 64
                if lod["size_after"] > limit:
                    print(
                        f"artifacts_summary: {key} is {lod['size_after']} bytes, above the recorded "
                        f"{want} (limit {limit})",
                        file=sys.stderr,
                    )
                    oversized.append(key)
        if oversized:
            print(
                "artifacts_summary: refusing a file that grew past its recorded size: "
                + ", ".join(oversized),
                file=sys.stderr,
            )
            return 4

    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
