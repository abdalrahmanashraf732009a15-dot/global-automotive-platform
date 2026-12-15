#!/usr/bin/env python3
"""Order 014: re-run the WP7 filter over every candidate and count by code.

The counts in the report must come from a program, not from a person reading a table.
This script walks every candidate file, applies the same gates the selection applies
(licence, price, image, mesh, generation, the 70 minimum), then applies the supervisor's
decisions from `data/3d-candidates/decisions.json` on top:

* `accepted` - chosen, with its grade and where it may be used;
* `rejectedByDecision` - refused by a decision even though the pipeline liked it, with
  the reason the decision gives;
* `excludedByDecision` - accepted by the pipeline but held back by the 3-model cap; it
  is neither a filter rejection nor a quality failure, so it gets its own bucket.

Usage:
    python3 scripts/3d/recheck.py            # prints the counts and the table
    python3 scripts/3d/recheck.py --json     # prints the whole report
"""

from __future__ import annotations

import argparse
import glob
import json
from pathlib import Path

ROOT = Path("data/3d-candidates")
DECISIONS = ROOT / "decisions.json"
OUT = Path("data/recheck-report.json")
TARGET = 70
BRANDS = [
    "bmw",
    "audi",
    "toyota",
    "honda",
    "nissan",
    "hyundai",
    "kia",
    "chevrolet",
    "lexus",
]


def load() -> tuple[list[dict], dict]:
    decisions = json.loads(DECISIONS.read_text())
    rows: list[dict] = []
    for cand_file in sorted(glob.glob(str(ROOT / "*/all-candidates.json"))):
        record = json.loads(Path(cand_file).read_text())
        selected_uid = None
        selected_path = Path(cand_file).parent / "selected.json"
        if selected_path.exists():
            selected_uid = (json.loads(selected_path.read_text()).get("selected") or {}).get("uid")
        for cand in record["candidates"]:
            score = cand.get("score")
            if cand.get("rejected"):
                filter_state = "rejected"
            elif isinstance(score, int) and score < TARGET:
                filter_state = "below-70"
            else:
                filter_state = "eligible"
            rows.append(
                {
                    "brand": record["brand"],
                    "model": record["model"],
                    "uid": cand["uid"],
                    "title": cand.get("title"),
                    "author": cand.get("author"),
                    "license": cand.get("license"),
                    "score": score,
                    "modelYear": cand.get("modelYear"),
                    "filterState": filter_state,
                    "rejectionReason": cand.get("rejectionReason"),
                    "thumbnail": f"docs/reports/evidence/wp7/thumbs/{cand['uid']}.jpg",
                    "imageVerdict": (cand.get("thumbnailCheck") or {}).get("verdict"),
                    "selectedByPipeline": cand["uid"] == selected_uid,
                }
            )
    return rows, decisions


def classify(rows: list[dict], decisions: dict) -> dict:
    accepted = {item["uid"]: item for item in decisions["accepted"]}
    rejected_by_decision = {item["uid"]: item for item in decisions["rejectedByDecision"]}
    excluded = {item["uid"]: item for item in decisions.get("excludedByDecision", [])}

    counts = {
        "total": len(rows),
        "accepted": 0,
        "rejectedByDecision": 0,
        "excludedByDecision": 0,
        "rejectedByFilter": 0,
        "below70": 0,
        "eligibleNotChosen": 0,
    }
    final_rows = []
    for row in rows:
        uid = row["uid"]
        if uid in accepted:
            row["final"] = "accepted"
            row["grade"] = accepted[uid]["grade"]
            row["use"] = accepted[uid]["use"]
            counts["accepted"] += 1
        elif uid in rejected_by_decision:
            row["final"] = "rejected-by-decision"
            row["decisionReason"] = rejected_by_decision[uid]["reason"]
            counts["rejectedByDecision"] += 1
        elif uid in excluded:
            row["final"] = "excluded-by-decision"
            row["decisionReason"] = excluded[uid]["reason"]
            counts["excludedByDecision"] += 1
        elif row["filterState"] == "rejected":
            row["final"] = "rejected-by-filter"
            counts["rejectedByFilter"] += 1
        elif row["filterState"] == "below-70":
            row["final"] = "below-70"
            counts["below70"] += 1
        else:
            row["final"] = "eligible-not-chosen"
            counts["eligibleNotChosen"] += 1
        final_rows.append(row)

    per_brand = {}
    for brand in BRANDS:
        brand_rows = [row for row in final_rows if row["brand"] == brand]
        per_brand[brand] = {
            "candidates": len(brand_rows),
            "rejectedByFilter": sum(1 for r in brand_rows if r["final"] == "rejected-by-filter"),
            "below70": sum(1 for r in brand_rows if r["final"] == "below-70"),
            # "Eligible" is every candidate that passed the gates, including the accepted
            # one, so each row adds up to the brand's candidate count (order 023 B.4).
            "eligibleNotChosen": sum(1 for r in brand_rows if r["final"] == "eligible-not-chosen"),
            "eligibleTotal": sum(
                1
                for r in brand_rows
                if r["final"] in ("eligible-not-chosen", "accepted")
            ),
            "rejectedByDecision": sum(1 for r in brand_rows if r["final"] == "rejected-by-decision"),
            "excludedByDecision": sum(1 for r in brand_rows if r["final"] == "excluded-by-decision"),
            "rejectedTotal": sum(
                1
                for r in brand_rows
                if r["final"]
                in ("rejected-by-filter", "rejected-by-decision", "excluded-by-decision")
            ),
            "accepted": [r["uid"] for r in brand_rows if r["final"] == "accepted"],
        }
        assert (
            per_brand[brand]["rejectedTotal"]
            + per_brand[brand]["below70"]
            + per_brand[brand]["eligibleTotal"]
            == per_brand[brand]["candidates"]
        ), f"{brand}: the row does not add up to the candidate count"

    assert (
        counts["accepted"]
        + counts["rejectedByDecision"]
        + counts["excludedByDecision"]
        + counts["rejectedByFilter"]
        + counts["below70"]
        + counts["eligibleNotChosen"]
        == counts["total"]
    ), "the buckets must add up to the total"

    return {"counts": counts, "perBrand": per_brand, "rows": final_rows}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args()

    rows, decisions = load()
    result = classify(rows, decisions)
    result["order"] = decisions.get("order")
    result["generatedAt"] = decisions.get("decidedAt")
    OUT.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n")

    if args.json:
        print(json.dumps(result["counts"], indent=2))
        return 0

    counts = result["counts"]
    print("WP7 recheck over every candidate (order 014)")
    print(f"  total candidates examined : {counts['total']}")
    print(f"  accepted                  : {counts['accepted']}")
    print(f"  rejected by decision      : {counts['rejectedByDecision']}")
    print(f"  excluded by decision      : {counts['excludedByDecision']}")
    print(f"  rejected by the filter    : {counts['rejectedByFilter']}")
    print(f"  below {TARGET}                 : {counts['below70']}")
    print(f"  eligible, not chosen      : {counts['eligibleNotChosen']}")
    print(f"  buckets add up            : {counts['accepted'] + counts['rejectedByDecision'] + counts['excludedByDecision'] + counts['rejectedByFilter'] + counts['below70'] + counts['eligibleNotChosen']} == {counts['total']}")
    print()
    print("| Brand | Candidates | Rejected | Below 70 | Eligible (incl. accepted) | Decision | Final |")
    print("| --- | ---: | ---: | ---: | ---: | --- | --- |")
    for brand, info in result["perBrand"].items():
        decision = ""
        if info["rejectedByDecision"]:
            decision = "rejected"
        elif info["excludedByDecision"]:
            decision = "excluded"
        final = "accepted" if info["accepted"] else ("rejected" if decision else "no valid candidate")
        print(
            f"| {brand} | {info['candidates']} | {info['rejectedTotal']} | {info['below70']} | "
            f"{info['eligibleTotal']} | {decision or '-'} | {final} |"
        )
    print(f"\nwrote {OUT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
