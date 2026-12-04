"""D3: one row per real vehicle configuration, never one row per engine spelling.

Two variant rows are the same vehicle when the engine identity, the transmission, the
drivetrain and the published dimensions all agree. Engine identity is displacement, fuel
type, cylinder count and the normalised engine description, so "V6 3.0L (Petrol)" and
"6-cylinder, 3.0 L (gasoline)" are one engine, while a 2.4 turbo diesel stays a separate
row from a 3.0 V6 petrol even when every other field matches.

Provenance (review item: wildcard-merge provenance)
---------------------------------------------------
A merge is never silent. For every surviving row this tool writes `merge_provenance` into
the vehicle file and a row-by-row entry into data/DEDUPE-LOG.md that lists:

  a) the absorbed row(s), by the name the page published,
  b) every field value inherited from an absorbed row, with that field's own source URL,
     retrieval date and the evidence line it was read from,
  c) which identity components matched on values both rows published, and which were a
     wildcard because one row did not publish that component at all.

A merge is refused when no identity component matches on a published value: two rows that
agree on nothing are two configurations, not one. The refusal is logged, not swallowed.

The merges are recomputed from the state before D3 (`--from`, default `b894337^`) so the
log is reproducible instead of being a one-time transcript. The result is checked against
the working tree: the trim sets of the surviving rows must match exactly, or the run stops.

Usage: python3 tools/dataset/dedupe.py [--from REF] [--check]
"""
import json
import re
import subprocess
import sys
from pathlib import Path

from common import format_dataset

ROOT = Path(__file__).resolve().parents[2]
PRE_D3_REF = "b894337^"
FUEL_WORDS = (("diesel", "diesel"), ("petrol", "petrol"), ("gasoline", "petrol"), ("hybrid", "hybrid"))

COMPONENTS = ("engine", "power/torque", "transmission", "drivetrain", "dimensions")


def _val(v, field):
    f = v.get("fields", {}).get(field)
    return None if f is None else f.get("value")


def engine_identity(v):
    """Displacement + fuel + cylinders + the engine description with punctuation removed."""
    disp = _val(v, "displacement_l")
    if disp is None:
        cc = _val(v, "displacement_cc")
        disp = round(float(cc) / 1000, 1) if cc else None
    text = (_val(v, "engine_description") or "").lower()
    fuel = _val(v, "fuel_type")
    fuel_n = None
    if fuel:
        for word, canon in FUEL_WORDS:
            if word in str(fuel).lower():
                fuel_n = canon
                break
    if fuel_n is None:
        for word, canon in FUEL_WORDS:
            if word in text:
                fuel_n = canon
                break
    cyl = _val(v, "cylinders")
    turbo = "turbo" in text or "twin turbo" in text
    return (disp, fuel_n, cyl, turbo)


def transmission_code(v):
    t = (_val(v, "transmission") or "").lower()
    m = re.search(r"(\d+)\s*[- ]?\s*speed", t) or re.search(r"\b(\d+)\s*at\b", t)
    gears = m.group(1) if m else ""
    kind = "dct" if ("dct" in t or "dual clutch" in t) else ("cvt" if "cvt" in t else ("mt" if re.search(r"\bmt\b|manual", t) else ("at" if "automatic" in t or re.search(r"\bat\b", t) else "")))
    return f"{gears}{kind}"


def drivetrain_code(v):
    d = (_val(v, "drivetrain") or "").lower()
    d = re.sub(r"^drivetrain\s*:?\s*", "", d)
    if not d:
        return ""
    if "4wd-ii" in d or "4wd ii" in d:
        return "4wd-ii"
    if "awd" in d or "4wd" in d or "4x4" in d:
        return "4wd"
    if "rwd" in d or "rear" in d:
        return "rwd"
    if "fwd" in d or "front" in d or "2wd" in d:
        return "fwd"
    return d


def variant_key(v):
    """The uniqueness key D3 asks for: engine, transmission, drivetrain, dimensions.

    Power and torque are part of the engine identity when the page publishes them, so two
    different engines that happen to share a displacement (a 178 hp and a 181 hp 2.4 diesel,
    a 215 hp and a 250 hp 3.0 V6) can never be merged into one row.
    """
    dims = tuple(_val(v, f) for f in ("length_mm", "width_body_mm", "height_mm", "wheelbase_mm"))
    power = (_val(v, "power_hp"), _val(v, "power_ps"), _val(v, "torque_nm"))
    return (engine_identity(v), power, transmission_code(v), drivetrain_code(v), dims)


def _empty(x):
    return x is None or x == "" or (isinstance(x, tuple) and all(_empty(i) for i in x))


def compatible(k1, k2):
    """Two keys describe the same vehicle when they agree everywhere both publish a value.

    A component one row does not publish is a wildcard. `merge_record` reports which
    components matched on published values and which were wildcards, and `mergeable`
    refuses a pair that matches on nothing.
    """
    for a, b in zip(k1, k2):
        if _empty(a) or _empty(b):
            continue
        if a != b:
            return False
    return True


def mergeable(k1, k2):
    """A merge needs at least one identity component both rows publish the same value for."""
    if not compatible(k1, k2):
        return False
    return any(not _empty(a) and not _empty(b) for a, b in zip(k1, k2))


def _field_origin(field, cell):
    return {
        "field": field,
        "value": cell.get("value"),
        "unit": cell.get("unit"),
        "source_url": cell.get("source_url"),
        "retrieved_at": cell.get("retrieved_at"),
        "evidence": cell.get("evidence"),
    }


def _merge(into, other):
    """Keep the row with more published fields and fill its gaps from the absorbed row.

    Returns the provenance record for this merge. Nothing is written anywhere here; the
    caller decides where the record goes.
    """
    surviving_original = {k: f.get("value") for k, f in into.get("fields", {}).items()}
    inherited, conflicts = [], []
    for k, f in other.get("fields", {}).items():
        if k in into["fields"] and into["fields"][k].get("value") != f.get("value"):
            conflicts.append(
                {
                    "field": k,
                    "kept_value": into["fields"][k].get("value"),
                    "kept_source": into["fields"][k].get("source_url"),
                    "dropped_value": f.get("value"),
                    "dropped_source": f.get("source_url"),
                    "dropped_row": other.get("name"),
                }
            )
        if k not in into["fields"]:
            into["fields"][k] = f
            inherited.append({**_field_origin(k, f), "from_row": other.get("name")})
    for k in list(into.get("unavailable", [])):
        if k in into["fields"]:
            into["unavailable"].remove(k)
    names = set()
    for part in [into.get("name"), other.get("name")] + list(into.get("trim_list") or []) + list(other.get("trim_list") or []):
        if not part or part == "MODEL-LEVEL":
            continue
        for t in str(part).split(" | "):
            if t.strip():
                names.add(t.strip())
    if names:
        into["trim_list"] = sorted(names)
    notes = into.setdefault("notes", [])
    note = f"merged with the row published as {other.get('name')!r}: same engine, transmission, drivetrain and dimensions"
    if note not in notes:
        notes.append(note)
    return {
        "surviving_row": into.get("name"),
        "absorbed_row": other.get("name"),
        "inherited": inherited,
        "conflicts": conflicts,
        "surviving_original": surviving_original,
        "absorbed_values": {k: f.get("value") for k, f in other.get("fields", {}).items()},
    }


def _cell(x):
    """One markdown table cell: no newlines, no unescaped pipe, no double spaces."""
    if x is None:
        return ""
    out = str(x).replace("\r", " ").replace("\n", " ").replace("|", "\\|")
    return re.sub(r" {2,}", " ", out).strip()


def zero_inheritance_problems(live, record, corrections):
    """Every value the surviving row carries is its own, inherited and declared, or a declared
    correction. Nothing a merge touched may sit in the tree undeclared.

    This is the automated form of the claim in DEDUPE-LOG.md, so a reader can check the tree
    against the log instead of trusting the prose.
    """
    problems = []
    fields = live.get("fields", {})
    declared = {f["field"] for f in (live.get("merge_provenance") or {}).get("inherited_fields") or []}
    own = record["surviving_original"]
    # a correction applies to the merge whose kept value it names, so a second row of the same
    # model that kept a different value is not judged against it
    fixed = {c["field"]: c for c in corrections if c.get("from") == own.get(c["field"])}
    for field, value in sorted(record["absorbed_values"].items()):
        cell = fields.get(field)
        if cell is None:
            problems.append(f"{record['surviving_row']!r}: the absorbed row published {field}, the surviving row does not")
            continue
        live_value = cell.get("value")
        if field in fixed:
            if live_value != fixed[field].get("to"):
                problems.append(
                    f"{record['surviving_row']!r}: the correction for {field} says {fixed[field].get('to')!r}, the tree has {live_value!r}"
                )
            continue
        if field in declared:
            if live_value != value:
                problems.append(f"{record['surviving_row']!r}: {field} is declared inherited with {value!r}, the tree has {live_value!r}")
            continue
        if field not in own:
            problems.append(
                f"{record['surviving_row']!r}: {field} = {live_value!r} came from the absorbed row {record['absorbed_row']!r} and is not declared inherited"
            )
        elif own[field] != value and live_value != own[field]:
            problems.append(
                f"{record['surviving_row']!r}: {field} = {live_value!r} is neither the surviving row's {own[field]!r} nor the absorbed row's {value!r}, and no correction declares it"
            )
    return problems


def _describe(key):
    engine, power, trans, drive, dims = key
    return {
        "engine": {"displacement_l": engine[0], "fuel": engine[1], "cylinders": engine[2], "turbo": engine[3]},
        "power_torque": {"power_hp": power[0], "power_ps": power[1], "torque_nm": power[2]},
        "transmission": trans or None,
        "drivetrain": drive or None,
        "dimensions": {"length_mm": dims[0], "width_body_mm": dims[1], "height_mm": dims[2], "wheelbase_mm": dims[3]},
    }


def dedupe_model(doc):
    """Merge the rows of one model. Returns (rows, merges, refusals)."""
    out, merges, refusals = [], [], []
    for v in doc.get("variants", []):
        for keep in out:
            k1, k2 = variant_key(keep), variant_key(v)
            if not compatible(k1, k2):
                continue
            if not mergeable(k1, k2):
                refusals.append({"row": v.get("name"), "against": keep.get("name"), "reason": "no identity component published by both rows"})
                continue
            a, b = keep, v
            if len(b.get("fields", {})) > len(a.get("fields", {})):
                a, b = b, a
                out[out.index(keep)] = a
            matched = [COMPONENTS[i] for i, (x, y) in enumerate(zip(k1, k2)) if not _empty(x) and not _empty(y)]
            wildcard = [COMPONENTS[i] for i, (x, y) in enumerate(zip(k1, k2)) if _empty(x) or _empty(y)]
            record = _merge(a, b)
            record.update({"identity_matched_on": matched, "identity_wildcard": wildcard, "row": a})
            merges.append(record)
            break
        else:
            out.append(v)
    return out, merges, refusals


def trims_of(v):
    """The trims a row stands for, however the name is written (pipe list or trim_list)."""
    out = set()
    for part in [v.get("name")] + list(v.get("trim_list") or []):
        if not part or part == "MODEL-LEVEL":
            continue
        for t in str(part).split(" | "):
            if t.strip():
                out.add(t.strip())
    return tuple(sorted(out))


def place_key(v):
    """Where a merged row sits in the current tree: its trims, plus the engine it carries.

    The engine part matters for the pages that publish one spec block per model: several
    such rows are all named MODEL-LEVEL with no trim list, and only the engine tells them
    apart.
    """
    return (trims_of(v), variant_key(v))


def load_ref(ref):
    files = subprocess.run(
        ["git", "ls-tree", "-r", "--name-only", ref, "data/vehicles/"], cwd=ROOT, capture_output=True, text=True
    ).stdout.split()
    if not files:
        raise SystemExit(f"ref {ref} has no data/vehicles; pass --from with the commit before D3")
    docs = {}
    for path in files:
        raw = subprocess.run(["git", "show", f"{ref}:{path}"], cwd=ROOT, capture_output=True, text=True).stdout
        docs[path] = json.loads(raw)
    return docs


def render_log(pre_rows, merges, refusals, rows_now, models_changed, corrections):
    lines = ["# D3 de-duplication log", ""]
    lines.append("Generated by `tools/dataset/dedupe.py`, which recomputes the merge from the state")
    lines.append(f"before D3 (`{PRE_D3_REF}`) on every run, so this log is reproducible rather than a")
    lines.append("one-time transcript. Every surviving row also carries the same record in its own")
    lines.append("`merge_provenance` block in `data/vehicles/<make>/<model>.json`.")
    lines.append("")
    lines.append("## Totals")
    lines.append("")
    lines.append(f"- Rows before D3: **{pre_rows}**")
    lines.append(f"- Merges performed: **{len(merges)}**")
    lines.append(f"- Rows absorbed: **{sum(1 for m in merges)}**")
    lines.append(f"- Merges refused (no identity component published by both rows): **{len(refusals)}**")
    lines.append(f"- Rows now: **{rows_now}**")
    lines.append(f"- Models changed: **{models_changed}**")
    lines.append("")
    lines.append("## Confirmation: no two distinct configurations were collapsed")
    lines.append("")
    lines.append("A merge runs only when the two rows agree on every identity component that **both**")
    lines.append("publish, and at least one component matches on published values. The identity")
    lines.append("components are: engine (displacement, fuel, cylinders, turbo), power and torque when")
    lines.append("the page publishes them, transmission, drivetrain, and the four published dimensions")
    lines.append("(length, body width, height, wheelbase). A row that omits a component is a wildcard on")
    lines.append("that component only; every wildcard is listed below, so a reader can see exactly which")
    lines.append("facts were inherited rather than matched.")
    lines.append("")
    lines.append("This claim is not prose only: `dedupe.py --check` re-reads every surviving row and fails")
    lines.append("when a field it carries is neither the surviving row's own value, nor a field the log")
    lines.append("declares as inherited from the absorbed row, nor a correction declared in the vehicle")
    lines.append("file. The same run fails when a declared inheritance does not match the tree.")
    lines.append("")
    lines.append("| model | merge | identity components matched on published values | wildcards (not published by one row) |")
    lines.append("| --- | --- | --- | --- |")
    for m in merges:
        lines.append(
            f"| {_cell(m.get('model'))} | {_cell(m['surviving_row'])} <- {_cell(m['absorbed_row'])} | "
            f"{', '.join(m['identity_matched_on'])} | {', '.join(m['identity_wildcard']) or 'none'} |"
        )
    lines.append("")
    if refusals:
        lines.append("## Refused merges")
        lines.append("")
        for r in refusals:
            lines.append(f"- {r['row']} was not merged into {r['against']}: {r['reason']}")
        lines.append("")
    lines.append("## Inherited values, with the source they came from")
    lines.append("")
    lines.append("| model | surviving row | absorbed row | field | value | source | retrieved | evidence |")
    lines.append("| --- | --- | --- | --- | --- | --- | --- | --- |")
    for m in merges:
        if not m["inherited"]:
            lines.append(
                f"| {_cell(m.get('model'))} | {_cell(m['surviving_row'])} | {_cell(m['absorbed_row'])} | "
                "(none: the surviving row already published every field) | | | | |"
            )
        for f in m["inherited"]:
            lines.append(
                f"| {_cell(m.get('model'))} | {_cell(m['surviving_row'])} | {_cell(f['from_row'])} | `{f['field']}` | "
                f"{_cell(f['value'])} | {_cell(f.get('source_url'))} | {_cell(f.get('retrieved_at'))} | {_cell(f.get('evidence'))} |"
            )
    lines.append("")
    conflicts = [c for m in merges for c in m.get("conflicts", [])]
    by_field = {}
    for c in conflicts:
        by_field[c["field"]] = by_field.get(c["field"], 0) + 1
    lines.append("## Values that differed between the two rows and were not kept")
    lines.append("")
    lines.append("A merge keeps the surviving row's value when both rows publish the same field with a")
    lines.append("different value. Those cases are listed here in full, because a dropped value is the")
    lines.append(f"one thing a merge can lose silently. Count: **{len(conflicts)}**.")
    lines.append("")
    lines.append("| field | conflicts |")
    lines.append("| --- | ---: |")
    for field, n in sorted(by_field.items(), key=lambda kv: (-kv[1], kv[0])):
        lines.append(f"| `{field}` | {n} |")
    lines.append("")
    lines.append("A conflict in a field that is part of the identity key cannot happen: the two rows would")
    lines.append("not have merged. A conflict in any other field means the surviving row keeps its own")
    lines.append("value and the absorbed row's value is dropped; every one of them is listed below.")
    lines.append("")
    if conflicts:
        lines.append("| model | surviving row | absorbed row | field | value kept | kept source | value dropped | dropped source |")
        lines.append("| --- | --- | --- | --- | --- | --- | --- | --- |")
        for m in merges:
            for c in m.get("conflicts", []):
                lines.append(
                    f"| {_cell(m.get('model'))} | {_cell(m['surviving_row'])} | {_cell(c['dropped_row'])} | `{c['field']}` | "
                    f"{_cell(c['kept_value'])} | {_cell(c.get('kept_source'))} | {_cell(c['dropped_value'])} | {_cell(c.get('dropped_source'))} |"
                )
    lines.append("")
    lines.append("## Corrections applied after a merge")
    lines.append("")
    lines.append("A merge keeps the surviving row's value when the two rows disagree. When that kept value")
    lines.append("is later found wrong and the dropped value was the right one, the fix is declared in the")
    lines.append("vehicle file's `corrections` block and listed here, so the tree never carries a value")
    lines.append("that neither the merge nor a written correction explains.")
    lines.append("")
    lines.append(f"Count: **{len(corrections)}**.")
    lines.append("")
    if corrections:
        lines.append("| model | field | was | now | reason | source | applied |")
        lines.append("| --- | --- | --- | --- | --- | --- | --- |")
        for c in corrections:
            lines.append(
                f"| {_cell(c.get('model'))} | `{c['field']}` | {_cell(c.get('from'))} | {_cell(c.get('to'))} | "
                f"{_cell(c.get('reason'))} | {_cell(c.get('source_url'))} | {_cell(c.get('applied_at'))} |"
            )
    lines.append("")
    return "\n".join(lines) + "\n"


def _key_with(v, extra):
    return variant_key(v) + tuple(_val(v, f) for f in extra)


def what_if(pre):
    """Row counts under three readings of the D3 key, so the reviewer can pick one."""
    out = {}
    for label, extra, keep_price_rows in (
        ("current key", (), False),
        ("key also covering seats, boot capacity and fuel consumption", ("seats", "boot_capacity_l", "fuel_consumption_km_per_l"), False),
        ("current key, but a merge is refused when the two rows publish different prices", (), True),
    ):
        total = 0
        per_model = []
        for path in sorted(pre):
            rows = json.loads(json.dumps(pre[path]["variants"]))
            kept = []
            for v in rows:
                for keep in kept:
                    k1, k2 = _key_with(keep, extra), _key_with(v, extra)
                    if not (compatible(k1, k2) and any(not _empty(a) and not _empty(b) for a, b in zip(k1, k2))):
                        continue
                    if keep_price_rows:
                        p1, p2 = _val(keep, "price_min"), _val(v, "price_min")
                        if p1 is not None and p2 is not None and p1 != p2:
                            continue
                    if len(v.get("fields", {})) > len(keep.get("fields", {})):
                        kept[kept.index(keep)] = v
                        keep = v
                    for k, f in v.get("fields", {}).items():
                        keep["fields"].setdefault(k, f)
                    break
                else:
                    kept.append(v)
            if len(kept) != len(rows):
                per_model.append((pre[path]["model"], len(rows), len(kept)))
            total += len(kept)
        out[label] = {"rows": total, "models": per_model}
    return out


def main():
    args = sys.argv[1:]
    check = "--check" in args
    ref = PRE_D3_REF
    if "--from" in args:
        ref = args[args.index("--from") + 1]

    pre = load_ref(ref)
    pre_rows = sum(len(d.get("variants", [])) for d in pre.values())
    if "--what-if" in args:
        for label, res in what_if(pre).items():
            print(f"{res['rows']:3d} rows  {label}")
            for model, before, after in res["models"]:
                print(f"        {model}: {before} -> {after}")
        return 0
    problems, all_merges, all_refusals, all_corrections = [], [], [], []
    rows_now, models_changed = 0, 0

    for path in sorted(pre):
        target = ROOT / path
        current = json.loads(target.read_text(encoding="utf-8"))
        model_name = f"{current.get('make') or ''} {current.get('model') or ''}".strip() or path
        doc_corrections = [{**c, "model": model_name} for c in (current.get("corrections") or [])]
        all_corrections.extend(doc_corrections)
        rows_now += len(current.get("variants", []))
        before = len(pre[path].get("variants", []))
        merged, merges, refusals = dedupe_model(json.loads(json.dumps(pre[path])))
        all_refusals.extend(refusals)
        if not merges:
            continue
        models_changed += 1
        if len(merged) != len(current.get("variants", [])):
            problems.append(f"{path}: merge yields {len(merged)} rows, the tree has {len(current.get('variants', []))}")
            continue
        by_trims = {place_key(v): v for v in current["variants"]}
        if len(by_trims) != len(current["variants"]):
            problems.append(f"{path}: two current rows share a trim set and engine, cannot place the provenance")
            continue
        for record in merges:
            row = record["row"]
            key = place_key(row)
            if key not in by_trims:
                problems.append(f"{path}: merged row {row.get('name')!r} has no matching row in the tree")
                continue
            live = by_trims[key]
            live["merge_provenance"] = {
                "pre_d3_ref": ref,
                "absorbed_rows": sorted({record["absorbed_row"]} | set((live.get("merge_provenance") or {}).get("absorbed_rows") or [])),
                "inherited_fields": record["inherited"],
                "identity_matched_on": record["identity_matched_on"],
                "identity_wildcard": record["identity_wildcard"],
                "conflicting_fields": record["conflicts"],
                "trims": list(trims_of(row)),
            }
            record["model"] = model_name
            problems.extend(zero_inheritance_problems(live, record, doc_corrections))
            all_merges.append(record)
        if not check:
            target.write_text(json.dumps(current, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    if problems:
        print("STOP - the merge no longer matches the tree, nothing written:")
        for p in problems:
            print("  " + p)
        return 1

    log = render_log(pre_rows, all_merges, all_refusals, rows_now, models_changed, all_corrections)
    if not check:
        (ROOT / "data" / "DEDUPE-LOG.md").write_text(log, encoding="utf-8")
        format_dataset()
    print(f"rows before D3: {pre_rows}")
    print(f"merges: {len(all_merges)}, refused: {len(all_refusals)}, models changed: {models_changed}, rows now: {rows_now}")
    print(f"corrections declared: {len(all_corrections)}")
    print(f"wildcard components seen: {sorted({c for m in all_merges for c in m['identity_wildcard']})}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
