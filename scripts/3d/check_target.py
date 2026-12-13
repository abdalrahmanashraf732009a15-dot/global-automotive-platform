#!/usr/bin/env python3
"""check_target.py - does each model reach the reduction that is possible?

Reads the record written by artifacts_summary.py and exits 3 when any model's
reduction is below 90% of the reduction that is possible without touching the
embedded images:

    reduction_pct >= reduction_possible * 0.9

Used by the "Reduction target (per model)" job, so a model that misses the
target fails the job instead of passing quietly.
"""

from __future__ import annotations

import json
import sys


def main(argv):
    if len(argv) != 1:
        print("usage: check_target.py PATH_TO_WP7_ARTIFACTS_SUMMARY.json", file=sys.stderr)
        return 2

    with open(argv[0], encoding="utf-8") as fh:
        doc = json.load(fh)

    models = doc.get("models") or []
    if not models:
        print("check_target: the record has no models", file=sys.stderr)
        return 2

    print(f"{'model':16s} {'reduction':>10s} {'possible':>9s} {'needed':>8s} {'status':>7s}")
    missed = []
    for model in models:
        needed = model["reduction_possible"] * 0.9
        ok = bool(model["meets_target"])
        if not ok:
            missed.append(model["name"])
        print(
            f"{model['name']:16s} {model['reduction_pct']:9.2f}% "
            f"{model['reduction_possible']:8.2f}% {needed:7.2f}% {'ok' if ok else 'MISS':>7s}"
        )

    if missed:
        print(
            "::error::target missed for "
            + ", ".join(missed)
            + " (reduction_pct < 90% of the possible reduction without touching images)",
            file=sys.stderr,
        )
        return 3
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
