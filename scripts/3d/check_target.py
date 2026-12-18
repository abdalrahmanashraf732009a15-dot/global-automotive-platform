#!/usr/bin/env python3
"""check_target.py - does each model reach the achievable-savings target?

The criterion is **achievable-savings**: how much of the reduction that is
actually available did the run take? Every number here is recomputed from the GLB
files themselves, never read from the record, so a record that drifts cannot make
a model pass:

    fixed             = images_size                         (from the source GLB)
    geometry_size     = size_before - fixed
    max_possible      = size_before - fixed - geometry_size * (1 - GEOMETRY_RATIO)
    achievable_target = max_possible * ACHIEVABLE_TARGET_PCT / 100
    meets_target      = (size_before - size_after) >= achievable_target

ACHIEVABLE_TARGET_PCT (default 90) and GEOMETRY_RATIO (default 0.5) come from the
environment. The record supplies only the model names and which models are
excluded from the criterion, with the reason it records for each.

    python3 scripts/3d/check_target.py \\
        --record docs/reports/wp7-artifacts-summary.json \\
        --source-dir apps/web/public/models \\
        --optimized-dir /tmp/out

Exit 3 when a model that is not excluded misses the target.
"""

from __future__ import annotations

import argparse
import json
import os
import struct
import sys

GLB_MAGIC = 0x46546C67
LODS = ("high", "medium", "low")


def read_glb_sizes(path):
    """(json_chunk_bytes, images_bytes) for a GLB, straight from the file."""
    with open(path, "rb") as fh:
        data = fh.read()
    if len(data) < 20:
        raise ValueError(f"{path} is too short to be a GLB")
    magic, _version, _total = struct.unpack("<III", data[:12])
    if magic != GLB_MAGIC:
        raise ValueError(f"{path} is not a GLB")
    json_len = struct.unpack("<I", data[12:16])[0]
    doc = json.loads(data[20 : 20 + json_len])
    image_bytes = 0
    for image in doc.get("images", []):
        view = image.get("bufferView")
        if view is None:
            continue
        image_bytes += doc["bufferViews"][view]["byteLength"]
    return json_len, image_bytes


def evaluate(source, optimized, target_pct, geometry_ratio):
    size_before = os.path.getsize(source)
    size_after = os.path.getsize(optimized)
    json_bytes, image_bytes = read_glb_sizes(source)  # the JSON chunk is read and reported, not subtracted

    fixed = image_bytes
    geometry = size_before - fixed
    max_possible = size_before - fixed - geometry * (1 - geometry_ratio)
    achievable_target = max_possible * (target_pct / 100.0)
    saved = size_before - size_after

    return {
        "size_before": size_before,
        "size_after": size_after,
        "json_chunk_size": json_bytes,
        "images_size": image_bytes,
        "geometry_size": geometry,
        "saved": saved,
        "saved_pct": round(saved / size_before * 100, 2) if size_before else 0.0,
        "max_possible_pct": round(max_possible / size_before * 100, 2) if size_before else 0.0,
        "target_pct": round(achievable_target / size_before * 100, 2) if size_before else 0.0,
        "meets_target": saved >= achievable_target,
    }


def main(argv):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--record", required=True)
    parser.add_argument("--source-dir", default="apps/web/public/models")
    parser.add_argument("--optimized-dir", required=True)
    parser.add_argument("--target-pct", type=float, default=float(os.environ.get("ACHIEVABLE_TARGET_PCT", "90")))
    parser.add_argument("--geometry-ratio", type=float, default=float(os.environ.get("GEOMETRY_RATIO", "0.5")))
    args = parser.parse_args(argv)

    with open(args.record, encoding="utf-8") as fh:
        record = json.load(fh)

    models = record.get("models") or []
    if not models:
        print("check_target: the record has no models", file=sys.stderr)
        return 2

    print(f"criterion: achievable-savings (target {args.target_pct:g}% of what is achievable, "
          f"geometry ratio {args.geometry_ratio:g})")
    print(
        f"{'model':16s} {'before':>10s} {'after':>10s} {'saved':>8s} "
        f"{'possible':>9s} {'target':>8s} {'status':>9s}"
    )

    missed = []
    for model in models:
        name = model["name"]
        source = os.path.join(args.source_dir, f"{name}.high.glb")
        optimized = os.path.join(args.optimized_dir, f"{name}.high-optimized.glb")
        if not (os.path.isfile(source) and os.path.isfile(optimized)):
            print(f"check_target: missing file for {name}", file=sys.stderr)
            return 2

        result = evaluate(source, optimized, args.target_pct, args.geometry_ratio)
        if model.get("excluded"):
            status = "excluded"
        else:
            status = "ok" if result["meets_target"] else "MISS"
            if not result["meets_target"]:
                missed.append(name)

        print(
            f"{name:16s} {result['size_before']:10d} {result['size_after']:10d} "
            f"{result['saved_pct']:7.2f}% {result['max_possible_pct']:8.2f}% "
            f"{result['target_pct']:7.2f}% {status:>9s}"
        )

    excluded = [m for m in models if m.get("excluded")]
    for model in excluded:
        print(f"\n{model['name']} is excluded from the criterion: {model.get('exclusion_reason')}")

    if missed:
        print(
            "::error::achievable-savings missed for "
            + ", ".join(missed)
            + " (the run saved less than the target share of what was achievable)",
            file=sys.stderr,
        )
        return 3
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
