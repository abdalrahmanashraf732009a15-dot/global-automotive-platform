"""Integrity check for data/vehicles: fails if any field lacks a source URL, a retrieval date or page evidence."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from common import FIELDS  # noqa

root = Path(__file__).resolve().parents[2] / "data" / "vehicles"
bad = 0
n = 0
for f in sorted(root.glob("*/*.json")):
    d = json.loads(f.read_text(encoding="utf-8"))
    assert f.stem == d["id"] and f.parent.name == d["make"], f
    for v in d["variants"]:
        for k, x in v["fields"].items():
            n += 1
            if k not in FIELDS or not (x.get("source_url", "").startswith("https://") and x.get("retrieved_at") and x.get("evidence")):
                print("MISSING PROVENANCE", f, v["name"], k)
                bad += 1
        for item in v.get("equipment", []):
            n += 1
            if not (item.get("source_url", "").startswith("https://") and item.get("retrieved_at") and item.get("evidence") and item.get("value")):
                print("MISSING PROVENANCE", f, v["name"], "equipment", item.get("value"))
                bad += 1
        absent = set(FIELDS) - set(v["fields"])
        declared = set(v["unavailable"])
        pending = set(v.get("not_recorded", []))
        assert not (declared & pending), f"{f}: {v['name']} lists {sorted(declared & pending)} as both unavailable and not_recorded"
        assert declared | pending == absent, (
            f"{f}: {v['name']} accounts for {len(declared | pending)} of {len(absent)} absent fields; "
            f"neither read nor recorded: {sorted(absent - declared - pending)}"
        )
print(f"{n} fields checked, {bad} without provenance")
sys.exit(1 if bad else 0)
