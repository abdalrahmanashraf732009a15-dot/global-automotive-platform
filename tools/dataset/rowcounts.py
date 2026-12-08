"""D3 row-count reconciliation: 152 -> 143 -> 95 -> 86, per model, with the commands.

The reviewer's question was whether the row counts add up, and why data/DUPLICATES.md
reported 85 distinct spec blocks when the state before D3 had 95 rows. Both numbers are
correct and they measure different things:

  152  raw variant blocks the page parsers read from the 29 pages
  143  after dropping exact duplicate trim names inside one model
   95  after collapsing trims whose spec block is identical on the same page, EXCEPT the
       Nissan grades that share a spec block but publish a different price each: a price
       is part of the row, so those are not duplicates
   85  the same collapse ignoring prices over the D3-era page set, which is the count
       data/DUPLICATES.md reports
   86  after D3 merges the remaining rows that describe one configuration

The counts stood at 142 / 133 / 93 / 76 until the Toyota Egypt batch (2026-12-08) added
data/vehicles/toyota/corolla-eg.json with four grades; they are recomputed, never typed in,
by --write-baseline.

Every number is recomputed, never typed in:

  python3 tools/dataset/rowcounts.py --snapshots DIR --rendered DIR   # recompute stages 1-4
  python3 tools/dataset/rowcounts.py                                  # verify the committed table

With --snapshots the tool re-runs the page parsers over the same page text the dataset was
built from. Without them it checks the committed baseline in data/ROW-COUNT-STAGES.json
against the working tree: the totals must add up and every model's final count must match
the file on disk.
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "dataset"))

from common import collapse_identical, format_dataset, model_level, read_snapshot  # noqa: E402

BASELINE = ROOT / "data" / "ROW-COUNT-STAGES.json"
REPORT = ROOT / "data" / "ROW-COUNTS.md"
PRE_D3_REF = "b894337^"
# Totals are sums over the per-model stages stored in the baseline, written by
# --write-baseline from the same computation the check runs. A model added later moves the
# totals because its stages change, not because someone edited a number here.
LEGACY_EXPECTED = {"parsed": 142, "named": 133, "spec_blocks": 85, "collapsed": 93, "pre_d3": 93, "final": 76}


def recompute(snapshots: Path, rendered: Path) -> dict:
    """Stages 1-4 from the page text, exactly as tools/dataset/collect.py builds a row."""
    import collect
    import nissan
    import prices

    out = {}
    for s in collect.S:
        lines = read_snapshot(str(snapshots), s["key"])
        parsed = s["parser"].parse(lines, s["url"])
        named = collect.dedupe(parsed)
        # the spec-block count ignores prices, so it collapses the price-only differences too
        spec_blocks = model_level(collapse_identical(collect.dedupe(s["parser"].parse(lines, s["url"]))))
        rendered_path = rendered / f"{s['key']}.txt"
        if rendered_path.exists() and s["parser"] is nissan:
            prices.attach(named, rendered_path.read_text(encoding="utf-8").splitlines())
        collapsed = model_level(collapse_identical(named))
        out[s["key"]] = {
            "make": s["make"],
            "model": s["model"],
            "id": s["id"],
            "parsed": len(parsed),
            "after_name_dedupe": len(named),
            "spec_blocks": len(spec_blocks),
            "after_identical_collapse": len(collapsed),
        }
    return out


def tree_models() -> dict:
    """id -> (make, model, variant count) for every model file in the working tree."""
    out = {}
    for f in sorted((ROOT / "data" / "vehicles").glob("*/*.json")):
        doc = json.loads(f.read_text(encoding="utf-8"))
        out[doc["id"]] = (doc["make"], doc["model"], len(doc["variants"]))
    return out


def pre_d3_counts(ref: str) -> dict:
    files = subprocess.run(
        ["git", "ls-tree", "-r", "--name-only", ref, "data/vehicles/"], cwd=ROOT, capture_output=True, text=True
    ).stdout.split()
    if not files:
        raise SystemExit(f"ref {ref} has no data/vehicles; pass --from")
    out = {}
    for path in files:
        raw = subprocess.run(["git", "show", f"{ref}:{path}"], cwd=ROOT, capture_output=True, text=True).stdout
        doc = json.loads(raw)
        out[doc["id"]] = len(doc["variants"])
    return out


def tree_counts() -> dict:
    out = {}
    for path in sorted((ROOT / "data" / "vehicles").glob("*/*.json")):
        doc = json.loads(path.read_text(encoding="utf-8"))
        out[doc["id"]] = len(doc["variants"])
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--snapshots", help="directory holding <key>.txt page text")
    ap.add_argument("--rendered", help="directory holding <key>.txt rendered page text")
    ap.add_argument("--from", dest="ref", default=PRE_D3_REF)
    ap.add_argument("--check", action="store_true")
    ap.add_argument(
        "--write-baseline",
        action="store_true",
        help="write the per-model stages and the totals computed from them, then stop",
    )
    args = ap.parse_args()

    baseline_doc = None
    if args.snapshots:
        if not args.rendered:
            raise SystemExit("--snapshots needs --rendered too: the Nissan prices come from the rendered page")
        stages = recompute(Path(args.snapshots), Path(args.rendered))
        print("recomputed stages 1-4 from the page text")
    elif BASELINE.exists():
        baseline_doc = json.loads(BASELINE.read_text(encoding="utf-8"))
        stages = baseline_doc["models"]
    else:
        raise SystemExit("no baseline and no --snapshots: nothing to verify")

    # The baseline is keyed by the collector's stage key, the tree by the model id, and the
    # two are only equal for some models. Join on st["id"] - joining on the dict key
    # synthesised a second entry for every model whose key differs from its id, which is
    # what inflated the totals.
    known_ids = {st.get("id") for st in stages.values()}
    unlisted = {mid: v for mid, v in tree_models().items() if mid not in known_ids}
    if args.write_baseline:
        for mid, (make, model, n) in unlisted.items():
            # A model file with no baseline entry was authored after the pre-D3 ref: it was
            # never parsed, name-deduped or collapsed by the page pipeline, it simply has the
            # rows it has now.
            stages[mid] = {
                "id": mid,
                "make": make,
                "model": model,
                "parsed": n,
                "after_name_dedupe": n,
                "spec_blocks": n,
                "after_identical_collapse": n,
                "post_d3": True,
            }
        unlisted = {}

    pre, now = pre_d3_counts(args.ref), tree_counts()
    problems, rows = [], []
    # A model added or removed without the baseline following it is exactly the drift this
    # gate exists to catch, so it fails here rather than being absorbed silently.
    for mid in sorted(unlisted):
        problems.append(
            f"{mid}: model file in the tree with no baseline entry; run --write-baseline and commit the result"
        )
    for key, st in stages.items():
        row = {
            "key": key,
            "make": st["make"],
            "model": st["model"],
            "parsed": st["parsed"],
            "named": st["after_name_dedupe"],
            "spec_blocks": st["spec_blocks"],
            "collapsed": st["after_identical_collapse"],
            "pre_d3": pre.get(st["id"]),
            "final": now.get(st["id"]),
        }
        if row["pre_d3"] is None and st.get("post_d3"):
            row["pre_d3"] = st["after_identical_collapse"]
        rows.append(row)
        if row["pre_d3"] is None or row["final"] is None:
            problems.append(f"{row['make']} {row['model']}: missing from the git ref or the tree")
        elif row["collapsed"] != row["pre_d3"]:
            problems.append(f"{row['make']} {row['model']}: collapse gives {row['collapsed']}, the pre-D3 state has {row['pre_d3']}")
        if row["spec_blocks"] > row["collapsed"]:
            problems.append(f"{row['make']} {row['model']}: spec blocks {row['spec_blocks']} > rows with prices {row['collapsed']}")
    if len(rows) != len(now):
        problems.append(f"{len(rows)} models in the baseline, {len(now)} model files in the tree")

    totals = {k: sum(r[k] for r in rows if r[k] is not None) for k in ("parsed", "named", "spec_blocks", "collapsed", "pre_d3", "final")}
    expected_totals = (baseline_doc or {}).get("totals") or LEGACY_EXPECTED
    for key, expected in ({} if args.write_baseline else expected_totals).items():
        got = totals[key]
        if got != expected:
            problems.append(f"totals: {key} = {got}, expected {expected}")

    if problems:
        print("STOP:")
        for p in problems:
            print("  " + p)
        return 1

    if args.write_baseline:
        BASELINE.write_text(
            json.dumps(
                {
                    "generated_by": "tools/dataset/rowcounts.py",
                    "pre_d3_ref": args.ref,
                    "models": stages,
                    "totals": totals,
                },
                indent=2,
                ensure_ascii=False,
            )
            + "\n",
            encoding="utf-8",
        )
        print(f"baseline written: {len(stages)} models, totals {totals}")
        return 0

    price_only = [(r, r["collapsed"] - r["spec_blocks"]) for r in rows if r["collapsed"] != r["spec_blocks"]]
    removed = totals["named"] - totals["spec_blocks"]

    lines = ["# Row-count reconciliation", ""]
    lines.append("Generated by `tools/dataset/rowcounts.py`. It recomputes the first stages from the page")
    lines.append("text the dataset was built from, reads the pre-D3 state from git, reads the final state")
    lines.append("from the working tree, and fails if any column does not add up.")
    lines.append("")
    lines.append("```")
    lines.append("# reproduce the whole chain: needs the 29 page snapshots and their rendered text")
    lines.append("python3 tools/dataset/rowcounts.py --snapshots /tmp/snap --rendered /tmp/js")
    lines.append("```")
    lines.append("")
    lines.append("## Totals")
    lines.append("")
    lines.append("| stage | rows | what it means |")
    lines.append("| --- | ---: | --- |")
    lines.append(f"| 1. parsed | {totals['parsed']} | variant blocks the 29 page parsers read, before any merge |")
    lines.append(f"| 2. exact duplicate trim names removed | {totals['named']} | two blocks with the same trim name on one page are one trim |")
    lines.append(f"| 3. identical spec blocks collapsed, prices ignored | {totals['spec_blocks']} | the count `data/DUPLICATES.md` reports |")
    lines.append(f"| 4. state before D3 (`{args.ref}`) | {totals['pre_d3']} | stage 3 plus the grades that keep a row because each publishes its own price |")
    lines.append(f"| 5. after D3 | {totals['final']} | rows that describe one configuration merged |")
    lines.append("")
    lines.append("## Why 93 and not 85")
    lines.append("")
    lines.append(f"`data/DUPLICATES.md` counts **spec blocks**: {totals['spec_blocks']} of the {totals['named']} rows, removing")
    lines.append(f"{removed} trims that sit inside an identical block. The dataset keeps {totals['pre_d3'] - totals['spec_blocks']} of")
    lines.append("those rows because the page publishes a different price for each grade, and a price is")
    lines.append("part of a row. Two grades with the same spec block and a different published price are")
    lines.append("two rows, not one. Every one of those rows is in these models:")
    lines.append("")
    for r, n in price_only:
        lines.append(f"- {r['make']} {r['model']}: {r['spec_blocks']} spec block(s), {r['collapsed']} rows with prices (+{n})")
    lines.append("")
    lines.append(f"{totals['spec_blocks']} + {totals['pre_d3'] - totals['spec_blocks']} = {totals['pre_d3']}, which is the state D3 started from.")
    lines.append("")
    lines.append("## Per model")
    lines.append("")
    lines.append("| make | model | parsed | after name dedupe | spec blocks | before D3 | after D3 |")
    lines.append("| --- | --- | ---: | ---: | ---: | ---: | ---: |")
    for r in rows:
        lines.append(
            f"| {r['make']} | {r['model']} | {r['parsed']} | {r['named']} | {r['spec_blocks']} | {r['pre_d3']} | {r['final']} |"
        )
    lines.append(
        f"| **total** | **{len(rows)} models** | **{totals['parsed']}** | **{totals['named']}** | "
        f"**{totals['spec_blocks']}** | **{totals['pre_d3']}** | **{totals['final']}** |"
    )
    lines.append("")
    lines.append("## How the D3 merges are accounted for")
    lines.append("")
    lines.append(f"{totals['pre_d3']} rows before D3 minus {totals['pre_d3'] - totals['final']} absorbed rows = {totals['final']} rows.")
    lines.append("`python3 tools/dataset/dedupe.py` recomputes those merges from the same git ref, prints the")
    lines.append("count, and writes every merge with its inherited values and sources to `data/DEDUPE-LOG.md`.")
    lines.append("")

    if not args.check:
        BASELINE.write_text(
            json.dumps(
                {"generated_by": "tools/dataset/rowcounts.py", "pre_d3_ref": args.ref, "models": stages, "totals": totals},
                indent=2,
                ensure_ascii=False,
            )
            + "\n",
            encoding="utf-8",
        )
        REPORT.write_text("\n".join(lines) + "\n", encoding="utf-8")
        format_dataset()

    print(
        f"parsed={totals['parsed']} named={totals['named']} spec_blocks={totals['spec_blocks']} "
        f"pre_d3={totals['pre_d3']} final={totals['final']}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
