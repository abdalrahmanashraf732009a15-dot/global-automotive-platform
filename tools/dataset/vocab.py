"""D8 and D9: controlled vocabularies with the raw string kept, and a trim_list per row.

D8: `drivetrain` and `transmission` keep the exact text the page publishes. Next to them,
`drivetrain_code` and `transmission_code` carry a controlled value, so two rows can be compared
without a spelling difference pretending to be a specification difference. The code is derived
only from the published string; where the string says nothing, the code is `not_published`.

D9: a row is one configuration, so its name is a single trim name or MODEL-LEVEL, and every trim
name that the merged row stands for is listed in `trim_list`.

Usage: python3 tools/dataset/vocab.py
"""
import json
import re
from pathlib import Path
from common import format_dataset

ROOT = Path(__file__).resolve().parents[2]

TRANSMISSION = [
    (r"(\d+)\s*[- ]?\s*speed\s*(automatic|at)\b", lambda m: f"{m.group(1)}at"),
    (r"\b(\d+)\s*at\b", lambda m: f"{m.group(1)}at"),
    (r"(\d+)\s*[- ]?\s*speed\s*manual\b", lambda m: f"{m.group(1)}mt"),
    (r"\b(\d+)\s*mt\b", lambda m: f"{m.group(1)}mt"),
    (r"\bcvt\b", lambda m: "cvt"),
    (r"\bdct\b|dual\s*clutch", lambda m: "dct"),
    (r"\bedu\b", lambda m: "edu"),
    (r"\bautomatic\b", lambda m: "at"),
    (r"\bmanual\b", lambda m: "mt"),
]


def transmission_code(raw):
    if not raw:
        return "not_published"
    t = raw.lower()
    for pat, fn in TRANSMISSION:
        m = re.search(pat, t)
        if m:
            return fn(m)
    return "unmapped"


def drivetrain_code(raw):
    if not raw:
        return "not_published"
    d = re.sub(r"^drivetrain\s*:?\s*", "", raw.lower()).strip()
    if not d:
        return "not_published"
    if "4wd-ii" in d or "4wd ii" in d:
        return "4wd-ii"
    if "awd" in d or "all-wheel" in d or "all wheel" in d:
        return "awd"
    if "4wd" in d or "4x4" in d:
        return "4wd"
    if "rwd" in d or "rear-wheel" in d or "rear wheel" in d:
        return "rwd"
    if "fwd" in d or "front-wheel" in d or "front wheel" in d or "2wd" in d:
        return "fwd"
    return "unmapped"


def main():
    counts = {"transmission": {}, "drivetrain": {}}
    rows = 0
    for path in sorted((ROOT / "data" / "vehicles").glob("*/*.json")):
        doc = json.loads(path.read_text(encoding="utf-8"))
        for v in doc["variants"]:
            rows += 1
            for raw_field, code_field, fn in (
                ("transmission", "transmission_code", transmission_code),
                ("drivetrain", "drivetrain_code", drivetrain_code),
            ):
                f = v["fields"].get(raw_field)
                if f:
                    code = fn(f["value"])
                    v["fields"][code_field] = {
                        "value": code,
                        "source_url": f["source_url"],
                        "retrieved_at": f["retrieved_at"],
                        "evidence": f["evidence"],
                        "derived_from": raw_field,
                    }
                else:
                    code = "not_published"
                counts[raw_field][code] = counts[raw_field].get(code, 0) + 1
            name = v.get("name") or ""
            if "|" in name:
                names = [n.strip() for n in name.split("|") if n.strip()]
                v["trim_list"] = sorted(set(v.get("trim_list") or []) | set(names))
                v["name"] = names[0] if len(names) == 1 else "MODEL-LEVEL"
            elif not v.get("trim_list") and name and name != "MODEL-LEVEL":
                v["trim_list"] = [name]
        path.write_text(json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("rows", rows)
    for k, v in counts.items():
        print(" ", k, dict(sorted(v.items())))


if __name__ == "__main__":
    main()
    format_dataset()
