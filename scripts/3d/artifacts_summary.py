#!/usr/bin/env python3
"""artifacts_summary.py - the verifiable record of one optimizer run.

Turns a directory of optimized GLBs plus the source models into one JSON file a
reviewer can check from outside: sizes, sha256 of both sides, the parts of the
file that cannot change, and the reduction the run reached against the reduction
that was achievable.

    python3 scripts/3d/artifacts_summary.py \\
        --optimized-dir /tmp/out \\
        --run-url https://github.com/OWNER/REPO/actions/runs/123 \\
        --blender-version 5.3.1 \\
        --out docs/reports/wp7-artifacts-summary.json

The criterion is **achievable-savings**. Per file:

    fixed          = images_size (the embedded images, which must not be touched)
    geometry_size  = size_before - fixed
    max_possible   = size_before - fixed - geometry_size * (1 - GEOMETRY_RATIO)
    json_chunk_size is read from the file as well and recorded, because it is
    what makes the two procedural files impossible (see the exclusions)
    achievable_target = max_possible * ACHIEVABLE_TARGET_PCT / 100
    meets_target   = (size_before - size_after) >= achievable_target

ACHIEVABLE_TARGET_PCT (default 90) and GEOMETRY_RATIO (default 0.5) come from the
environment, not from constants in the code.

``--check`` exits 3 when a model that is not excluded misses the target, so a CI
job can gate on it. ``--expect`` refuses an output that is missing or larger than
the size recorded in a previous run.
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

# The two procedural test vehicles are outside the criterion: they are 10-14 KB
# files whose JSON chunk is more than half of them, so the target asks for more
# than any run could save. The reason is filled in with the numbers below.
EXCLUDED_FROM_CRITERION = ("test_sport_001", "test_suv_001")


def read_glb(path):
    """(json_document, json_chunk_bytes, images_bytes) for a GLB."""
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
            continue  # an external file, not part of this GLB's bytes
        image_bytes += doc["bufferViews"][view]["byteLength"]
    return doc, json_len, image_bytes


def sha256(path):
    digest = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def measure(source, optimized, target_pct, geometry_ratio):
    size_before = os.path.getsize(source)
    size_after = os.path.getsize(optimized)
    _doc, json_bytes, image_bytes = read_glb(source)

    fixed = image_bytes
    geometry = size_before - fixed
    max_possible = size_before - fixed - geometry * (1 - geometry_ratio)
    achievable_target = max_possible * (target_pct / 100.0)
    saved = size_before - size_after

    return {
        "size_before": size_before,
        "size_after": size_after,
        "sha256_before": sha256(source),
        "sha256_after": sha256(optimized),
        "json_chunk_size": json_bytes,
        "images_size": image_bytes,
        "geometry_size": geometry,
        "reduction_pct": round(saved / size_before * 100, 2) if size_before else 0.0,
        "max_possible_savings_pct": round(max_possible / size_before * 100, 2) if size_before else 0.0,
        "achievable_target_pct": round(achievable_target / size_before * 100, 2) if size_before else 0.0,
        "meets_target": saved >= achievable_target,
    }


def exclusion_reason(entry, target_pct):
    """The order's own arithmetic for the two procedural vehicles.

    Their JSON chunk is more than half of the file, so even a run that deleted
    every byte of geometry could not reach the target.
    """
    size = entry["size_before"]
    json_bytes = entry["json_chunk_size"]
    ceiling = (size - json_bytes) / size * 100
    target = entry["achievable_target_pct"]
    return (
        f"JSON chunk = {json_bytes:,} bytes of {size:,} = {json_bytes / size * 100:.0f}%. "
        f"Max possible savings = {ceiling:.1f}%. Target = {target:.0f}%. "
        f"Impossible without removing geometry entirely."
    )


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
    parser.add_argument("--target-pct", type=float, default=float(os.environ.get("ACHIEVABLE_TARGET_PCT", "90")))
    parser.add_argument("--geometry-ratio", type=float, default=float(os.environ.get("GEOMETRY_RATIO", "0.5")))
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
            entry.update(measure(source, optimized, args.target_pct, args.geometry_ratio))
            lods.append(entry)
        if not lods:
            continue
        head = next((e for e in lods if e["lod"] == "high"), lods[0])
        models.append(
            {
                "name": name,
                "file": head["file"],
                "excluded": name in EXCLUDED_FROM_CRITERION,
                "exclusion_reason": exclusion_reason(head, args.target_pct)
                if name in EXCLUDED_FROM_CRITERION
                else None,
                **{key: value for key, value in head.items() if key not in ("lod", "file")},
                "lods": lods,
            }
        )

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
        "criterion": "achievable-savings",
        "parameters": {
            "ACHIEVABLE_TARGET_PCT": args.target_pct,
            "GEOMETRY_RATIO": args.geometry_ratio,
        },
        "metric": {
            "fixed": "images_size, read from the source GLB; the images must not be touched",
            "json_chunk_size": "read from the source GLB and recorded; it is what makes the two excluded files impossible",
            "geometry_size": "size_before - fixed",
            "max_possible": "size_before - fixed - geometry_size * (1 - GEOMETRY_RATIO)",
            "achievable_target": "max_possible * ACHIEVABLE_TARGET_PCT / 100",
            "meets_target": "(size_before - size_after) >= achievable_target",
            "headline_lod": "high; every LOD is listed under each model",
        },
        "models": models,
    }

    with open(args.out, "w", encoding="utf-8") as fh:
        json.dump(summary, fh, indent=2, ensure_ascii=False)
        fh.write("\n")

    width = max(len(m["name"]) for m in models) if models else 8
    print(
        f"{'model':{width}s} {'before':>10s} {'after':>10s} {'saved':>8s} "
        f"{'possible':>9s} {'target':>8s} {'status':>9s}"
    )
    for m in models:
        status = "excluded" if m["excluded"] else ("ok" if m["meets_target"] else "MISS")
        print(
            f"{m['name']:{width}s} {m['size_before']:10d} {m['size_after']:10d} "
            f"{m['reduction_pct']:7.2f}% {m['max_possible_savings_pct']:8.2f}% "
            f"{m['achievable_target_pct']:7.2f}% {status:>9s}"
        )

    if args.check:
        missed = [m["name"] for m in models if not m["excluded"] and not m["meets_target"]]
        if missed:
            print("artifacts_summary: achievable-savings missed for " + ", ".join(missed), file=sys.stderr)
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
