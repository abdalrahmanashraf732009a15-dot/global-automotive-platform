"""Build the single export of the whole dataset and the coverage report.

Usage: python3 tools/dataset/export.py
Reads data/vehicles/**/*.json; writes data/export/ and data/COVERAGE.md.
"""
import csv
import json
import os
import re
import subprocess
import sys
import time
import zipfile
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from common import FIELDS, RETRIEVED_AT, format_dataset  # noqa

ROOT = Path(__file__).resolve().parents[2]


# The stamp is a number recorded in the repository, not a clock and not a git lookup.
# `docs/reports/epoch.txt` holds the commit time of the data the workbook is built from. A git
# lookup cannot be used: CI checks a pull request out as a merge commit and path-limited
# history walks differently there, so the same data came out stamped 2026-12-07 in CI and
# 2026-12-10 locally. A recorded number is the same everywhere and changes only when someone
# changes the data and updates the file with it.
EPOCH_FILE = Path(__file__).resolve().parents[2] / "docs" / "reports" / "epoch.txt"


def build_epoch() -> int:
    """The timestamp the export stamps into the workbook (order 023 B.1).

    Read from `docs/reports/epoch.txt`. No environment override and no clock: the same
    checkout always produces the same bytes. A missing or malformed file falls back to
    1970-01-01T00:00:00+00:00 rather than "now".
    """
    try:
        value = EPOCH_FILE.read_text().strip()
    except OSError:
        return 0
    return int(value) if value.isdigit() else 0


BUILD_EPOCH = build_epoch()


def normalise_zip(path: Path, epoch: int) -> None:
    """Rewrite an xlsx so its zip container is byte-identical between runs.

    openpyxl stamps every entry with the current time, so the same content produced two
    different files. The entries keep their order and bytes; only the timestamps and the
    fixed attributes are replaced, which is what a reproducible archive needs. Two runs on
    the same interpreter produce identical bytes; the deflate stream itself depends on the
    zlib build, so another machine can compress the same content into a different container
    (see the note in tools/dataset/test_export_deterministic.py).
    """
    stamp = time.gmtime(epoch)[:6]
    iso = datetime.fromtimestamp(epoch, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    with zipfile.ZipFile(path) as src:
        entries = [(info, src.read(info.filename)) for info in src.infolist()]
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as dst:
        for info, data in entries:
            if info.filename == "docProps/core.xml":
                # openpyxl stamps dcterms:modified with the wall clock while saving, which
                # would defeat the fixed properties; pin it to the build epoch as well.
                text = data.decode("utf-8")
                text = re.sub(
                    r"(<dcterms:modified[^>]*>)[^<]*(</dcterms:modified>)",
                    rf"\g<1>{iso}\g<2>",
                    text,
                )
                text = re.sub(
                    r"(<dcterms:created[^>]*>)[^<]*(</dcterms:created>)",
                    rf"\g<1>{iso}\g<2>",
                    text,
                )
                data = text.encode("utf-8")
            fixed = zipfile.ZipInfo(info.filename, date_time=stamp)
            fixed.compress_type = zipfile.ZIP_DEFLATED
            fixed.external_attr = 0o644 << 16
            fixed.create_system = 0
            dst.writestr(fixed, data)
files = sorted((ROOT / "data" / "vehicles").glob("*/*.json"))
models = [json.loads(f.read_text(encoding="utf-8")) for f in files]

out = ROOT / "data" / "export"
out.mkdir(exist_ok=True)

# Catalogue rule: a record that does not publish every schema field is a PARTIAL
# specification. It is rendered as one - the count of published fields, the list of
# unavailable fields, and no empty specification table - and never as a full spec sheet.
# The rule travels in the data so a consumer reads it instead of deciding for itself.
for _m in models:
    for _v in _m["variants"]:
        _published = len(_v["fields"])
        _v["spec_completeness"] = {
            "published": _published,
            "of": len(FIELDS),
            "level": "full" if _published == len(FIELDS) else "partial",
            "render": "partial records show the published count and the unavailable list, never a full spec table",
        }

# 1. whole dataset, nested
(out / "dataset.json").write_text(
    json.dumps({"generated_from": "data/vehicles/*/*.json", "retrieved_at": RETRIEVED_AT, "models": models}, ensure_ascii=False, indent=1) + "\n",
    encoding="utf-8",
)

# 2. one row per field value, with its own source
with open(out / "dataset-fields.csv", "w", newline="", encoding="utf-8-sig") as fh:
    w = csv.writer(fh)
    w.writerow(["make", "model", "market", "variant", "field", "value", "unit", "source_url", "retrieved_at", "evidence_text_from_page"])
    for m in models:
        for v in m["variants"]:
            for k in FIELDS:
                f = v["fields"].get(k)
                if f:
                    w.writerow([m["make"], m["model"], m["market"], v["name"], k, f["value"], f.get("unit", ""), f["source_url"], f["retrieved_at"], f["evidence"]])
        # D2: a model-level price is a published value too, so it gets its own Fields row with its
        # own evidence, instead of existing only as a column on the model. The variant column says
        # MODEL-LEVEL because the page ties the figure to the model, not to a spec block.
        for k in ("price_min", "price_max"):
            mf = m.get("model_fields", {}).get(k)
            if not mf:
                continue
            w.writerow([m["make"], m["model"], m["market"], "MODEL-LEVEL", f"model_{k}", mf["value"], mf.get("currency", ""), m["sources"][0]["url"], m["sources"][0]["retrieved_at"], mf.get("evidence", "")])

# 3. one row per variant, one column per field; a blank cell means NOT published on the source page
with open(out / "dataset-variants.csv", "w", newline="", encoding="utf-8-sig") as fh:
    w = csv.writer(fh)
    w.writerow(["make", "model", "market", "variant", "trim_list", "source_url", "retrieved_at"] + FIELDS + ["model_price_min", "model_price_max"])
    for m in models:
        for v in m["variants"]:
            mf = m.get("model_fields", {})
            w.writerow([m["make"], m["model"], m["market"], v["name"], "; ".join(v.get("trim_list") or []), m["sources"][0]["url"], m["sources"][0]["retrieved_at"]] + [v["fields"][k]["value"] if k in v["fields"] else "" for k in FIELDS] + [mf.get("price_min", {}).get("value", ""), mf.get("price_max", {}).get("value", "")])

# 4. coverage
nv = sum(len(m["variants"]) for m in models)
have = Counter()
for m in models:
    for v in m["variants"]:
        for k in v["fields"]:
            have[k] += 1
total_fields = sum(have.values())
no_source = sum(1 for m in models for v in m["variants"] for f in v["fields"].values() if not (f.get("source_url") and f.get("retrieved_at") and f.get("evidence")))
per_model = []
for m in models:
    n = len(m["variants"])
    got = sum(len(v["fields"]) for v in m["variants"])
    per_model.append((m["make"], m["model"], m["market"], n, got, got / (n * len(FIELDS)) * 100))

lines = [
    "# Dataset coverage",
    "",
    f"Generated by `tools/dataset/export.py`. Retrieval date of every source: {RETRIEVED_AT}.",
    "",
    "The field list below is the schema itself (`FIELDS` in `tools/dataset/common.py`), and the counts",
    "are computed from the model files on every run, so this report cannot drift from the schema.",
    "The same numbers are written to `data/export/coverage.json` for machine use.",
    "",
    f"- Models (one file each): **{len(models)}**",
    f"- Variants (trims / engine versions as listed on the source page): **{nv}**",
    f"- Field values present: **{total_fields}** of {nv * len(FIELDS)} possible ({total_fields / (nv * len(FIELDS)) * 100:.1f}%)",
    f"- Field values present that carry a source URL, retrieval date and page evidence: **{total_fields - no_source} of {total_fields}** ({(total_fields - no_source) / total_fields * 100:.1f}%)",
    "- A field the source page does not publish is left empty and listed under `unavailable` in the model file. Nothing is estimated.",
    "",
    "## Coverage per field (variants that have it)",
    "",
    "| Field | Variants | % |",
    "| --- | ---: | ---: |",
]
for k in FIELDS:
    lines.append(f"| {k} | {have[k]} / {nv} | {have[k] / nv * 100:.0f}% |")
lines += ["", "## Coverage per model", "", "| Make | Model | Market | Variants | Fields present | % of possible |", "| --- | --- | --- | ---: | ---: | ---: |"]
for r in sorted(per_model):
    lines.append(f"| {r[0]} | {r[1]} | {r[2]} | {r[3]} | {r[4]} | {r[5]:.0f}% |")
lines += [
    "",
    "## Records that are partial specifications",
    "",
    "A record that does not publish every schema field is a partial specification. The catalogue",
    "renders it as one: the published field count, the unavailable list, and no empty spec table.",
    "It is never presented as a full spec sheet.",
    "",
    "| Make | Model | Variant | Published | Of | Level |",
    "| --- | --- | --- | ---: | ---: | --- |",
]
for _m in models:
    for _v in _m["variants"]:
        _c = _v["spec_completeness"]
        lines.append(f"| {_m['make']} | {_m['model']} | {_v['name']} | {_c['published']} | {_c['of']} | {_c['level']} |")

(ROOT / "data" / "COVERAGE.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
(out / "coverage.json").write_text(
    json.dumps(
        {
            "generated_by": "tools/dataset/export.py",
            "schema_fields": FIELDS,
            "retrieved_at": RETRIEVED_AT,
            "models": len(models),
            "variants": nv,
            "values_present": total_fields,
            "values_possible": nv * len(FIELDS),
            "values_without_source": no_source,
            "partial_records": [
                {
                    "make": _m["make"],
                    "model": _m["model"],
                    "market": _m["market"],
                    "variant": _v["name"],
                    "published": _v["spec_completeness"]["published"],
                    "of": _v["spec_completeness"]["of"],
                    "level": _v["spec_completeness"]["level"],
                }
                for _m in models
                for _v in _m["variants"]
            ],
            "per_field": {k: {"variants": have[k], "of": nv} for k in FIELDS},
            "per_model": [
                {"make": r[0], "model": r[1], "market": r[2], "variants": r[3], "values_present": r[4]}
                for r in sorted(per_model)
            ],
        },
        ensure_ascii=False,
        indent=1,
    )
    + "\n",
    encoding="utf-8",
)
print(len(models), nv, total_fields, no_source)

# 5. one workbook for sending to the owner (needs openpyxl; skipped if missing)
# Force ElementTree serialization: lxml is an optional openpyxl dependency that
# may exist locally but not in CI, and the two serializers emit different XML
# bytes for identical content, which made the committed workbook irreproducible
# in CI (dataset drift gate). Forced, not setdefault, so no environment can
# reintroduce the difference.
os.environ["OPENPYXL_LXML"] = "False"
try:
    from openpyxl import Workbook
    from openpyxl.styles import Font
    from openpyxl.utils import get_column_letter

    wb = Workbook()
    # fixed document properties and a normalised zip container, so two runs on the same
    # checkout produce byte-identical files
    wb.properties.creator = "tools/dataset/export.py"
    wb.properties.lastModifiedBy = "tools/dataset/export.py"
    # Stamped with the commit time (BUILD_EPOCH), never with the moment the file happened to
    # be built, so the workbook carries a stable timestamp that the environment cannot move.
    wb.properties.created = datetime.fromtimestamp(BUILD_EPOCH, tz=timezone.utc).replace(tzinfo=None)
    wb.properties.modified = datetime.fromtimestamp(BUILD_EPOCH, tz=timezone.utc).replace(tzinfo=None)
    ws = wb.active
    ws.title = "Read me"
    for row in [
        ["Vehicle dataset, first batch"],
        ["Status", "NOT APPROVED - owner decides"],
        ["Retrieved", RETRIEVED_AT],
        ["Models", len(models)],
        ["Variants", nv],
        ["Field values present", total_fields],
        ["Field values with source URL + date + page evidence", total_fields - no_source],
        ["Rule", "A blank cell means the source page does not publish that value. Nothing is estimated."],
        ["Sheets", "Variants = one row per variant. Fields = one row per value with its own source. Coverage = per field."],
    ]:
        ws.append(row)
    ws["A1"].font = Font(bold=True, size=14)
    ws.column_dimensions["A"].width = 48
    ws.column_dimensions["B"].width = 80

    def sheet(name, header, rows, widths=None):
        s = wb.create_sheet(name)
        s.append(header)
        for c in s[1]:
            c.font = Font(bold=True)
        for r in rows:
            s.append(r)
        s.freeze_panes = "A2"
        for i, h in enumerate(header, 1):
            s.column_dimensions[get_column_letter(i)].width = (widths or {}).get(h, max(12, min(40, len(h) + 4)))
        return s

    vrows = [
        [m["make"], m["model"], m["market"], v["name"], m["sources"][0]["url"], m["sources"][0]["retrieved_at"]]
        + [v["fields"][k]["value"] if k in v["fields"] else None for k in FIELDS]
        + [m.get("model_fields", {}).get("price_min", {}).get("value"), m.get("model_fields", {}).get("price_max", {}).get("value")]
        for m in models
        for v in m["variants"]
    ]
    sheet("Variants", ["make", "model", "market", "variant", "source_url", "retrieved_at"] + FIELDS + ["model_price_min", "model_price_max"], vrows, {"variant": 40, "source_url": 60})
    mrows = [
        [m["make"], m["model"], m["market"], mf.get("price_min", {}).get("value"), mf.get("price_max", {}).get("value"), mf.get("price_currency", {}).get("value"), mf.get("trims_priced"), mf.get("price_min", {}).get("note")]
        for m in models
        for mf in [m.get("model_fields", {})]
        if mf
    ]
    sheet("Model prices", ["make", "model", "market", "price_min", "price_max", "currency", "trims_priced", "note"], mrows, {"note": 70})
    frows = [
        [m["make"], m["model"], m["market"], v["name"], k, v["fields"][k]["value"], v["fields"][k].get("unit", ""), v["fields"][k]["source_url"], v["fields"][k]["retrieved_at"], v["fields"][k]["evidence"]]
        for m in models
        for v in m["variants"]
        for k in FIELDS
        if k in v["fields"]
    ]
    sheet("Fields", ["make", "model", "market", "variant", "field", "value", "unit", "source_url", "retrieved_at", "evidence"], frows, {"variant": 40, "source_url": 60, "evidence": 70})
    sheet("Coverage", ["field", "variants_with_value", "variants_total", "percent"], [[k, have[k], nv, round(have[k] / nv * 100)] for k in FIELDS])
    wb.save(out / "dataset.xlsx")
    normalise_zip(out / "dataset.xlsx", BUILD_EPOCH)
except ImportError:
    pass

format_dataset()
