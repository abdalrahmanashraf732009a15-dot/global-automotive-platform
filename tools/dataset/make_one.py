"""Run one hand-entered source module and write its model file, with collect.py's evidence check.

collect.py needs a snapshot for every registered source at once; this runs a single one so a
new model can be added without the whole snapshot set. Same assertion, same output shape.

Usage: python3 tools/dataset/make_one.py <key> <snapshot.txt>
"""
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from common import RETRIEVED_AT, read_snapshot, write_model  # noqa

ROOT = HERE.parents[1]

SOURCES = {
    "x6": dict(
        module="bmw",
        make="bmw",
        id="x6",
        model="X6",
        market="Saudi Arabia",
        publisher="BMW Saudi Arabia (bmw-saudiarabia.com)",
        url="https://www.bmw-saudiarabia.com/static/pdf/THE-X6.pdf",
    ),
    "a6": dict(
        module="audi_td",
        make="audi",
        id="a6",
        model="A6 Sedan",
        market="Germany",
        publisher="Audi AG technical data sheet (uploads.audi.com)",
        url="https://uploads.audi.com/system/production/car_motorizations/1702/file_en/febad59c6ec7141aea704c6e7c49da98ad3fef55/eTD-Audi-A6-Sedan-TFSI-quattro-200kW-S_tronic_260528.pdf",
        source_note="public official Audi technical data sheet for the German program; the host serves no robots.txt (the file is absent, not restrictive) and audi.com's own robots.txt disallows only /admin",
    ),
    "cclass": dict(
        module="mercedes_eg",
        make="mercedes-benz",
        id="c-class",
        model="C-Class",
        market="Egypt",
        publisher="Mercedes-Benz Egypt (mercedes-benz.com.eg)",
        url="https://www.mercedes-benz.com.eg/en/passengercars/models/saloon/c-class/overview.html",
    ),
}


def flat(s):
    return re.sub(r"\s+", " ", re.sub(r"[|#*]", " ", s)).strip()


def main(key, snap_path):
    spec = dict(SOURCES[key])
    mod = __import__(spec.pop("module"))
    lines = Path(snap_path).read_text(encoding="utf-8").splitlines()
    text = flat("\n".join(lines))
    vs = mod.parse(lines, spec["url"])
    assert vs, key
    for v in vs:
        for k, f in v.fields.items():
            for seg in f["evidence"].split(" ; "):
                assert flat(seg) in text, (key, v.name, k, f["evidence"])
    doc = {
        "id": spec["id"],
        "make": spec["make"],
        "model": spec["model"],
        "market": spec["market"],
        "sources": [
            {
                "url": spec["url"],
                "retrieved_at": RETRIEVED_AT,
                "publisher": spec["publisher"],
                "publisher_type": "official regional brand site (importer/distributor-operated sites are not distinguished)",
                **({"robots_basis": spec["source_note"]} if spec.get("source_note") else {}),
            }
        ],
        "variants": [v.as_json() for v in vs],
    }
    write_model(ROOT, spec["make"], spec["id"], doc)
    print(f"{key}: {len(vs)} variant(s), {sum(len(v.fields) for v in vs)} fields -> data/vehicles/{spec['make']}/{spec['id']}.json")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
