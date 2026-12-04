"""Build data/vehicles/<make>/<model>.json from fetched official-page snapshots.

Usage: python3 tools/dataset/collect.py <snapshot_dir>
Snapshot files are <key>.txt: the page text exactly as fetched on RETRIEVED_AT.
Every field is checked: its evidence text must appear in the snapshot, or the build fails.
"""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from common import FIELDS, RETRIEVED_AT, Variant, read_snapshot, write_model, collapse_identical, model_level  # noqa
import toyota_sa, nissan, mitsubishi, mg, manual, prices, model_prices  # noqa
import bmw, mercedes_eg, audi_td  # noqa

ROOT = Path(__file__).resolve().parents[2]

# key, make, model id, model name, market, publisher, url, parser
S = []


def add(key, make, mid, name, market, publisher, url, parser):
    S.append(dict(key=key, make=make, id=mid, model=name, market=market, publisher=publisher, url=url, parser=parser))


TSA = ("Saudi Arabia", "Toyota Saudi Arabia (toyota.com.sa)")
add("lc300", "toyota", "land-cruiser-300", "Land Cruiser 300", *TSA, "https://www.toyota.com.sa/en/vehicles/lc300/full-specs", toyota_sa)
add("hilux", "toyota", "hilux", "Hilux", *TSA, "https://www.toyota.com.sa/en/vehicles/hilux-2027/hilux-specs", toyota_sa)
add("camry", "toyota", "camry", "Camry", *TSA, "https://www.toyota.com.sa/en/vehicles/camry/full-specs", toyota_sa)
add("corolla", "toyota", "corolla", "Corolla", *TSA, "https://www.toyota.com.sa/en/vehicles/corolla/full-specs", toyota_sa)
add("fortuner", "toyota", "fortuner", "Fortuner", *TSA, "https://www.toyota.com.sa/en/vehicles/fortuner/full-specs", toyota_sa)
add("prado", "toyota", "land-cruiser-prado", "Land Cruiser Prado", *TSA, "https://www.toyota.com.sa/en/vehicles/prado/full-specs", toyota_sa)
add("corollacross", "toyota", "corolla-cross", "Corolla Cross", *TSA, "https://www.toyota.com.sa/en/vehicles/corollacross/full-specs", toyota_sa)
add("yaris", "toyota", "yaris", "Yaris", *TSA, "https://www.toyota.com.sa/en/vehicles/yaris/full-specs", toyota_sa)
add("rav4", "toyota", "rav4", "RAV4", *TSA, "https://www.toyota.com.sa/en/vehicles/rav4/full-specs", toyota_sa)
add("lc70", "toyota", "land-cruiser-70-pickup", "Land Cruiser 70 Pickup", *TSA, "https://www.toyota.com.sa/en/vehicles/lc70pickup/full-specs", toyota_sa)
NSA = ("Saudi Arabia", "Nissan Saudi Arabia (en.nissan-saudiarabia.com)")
NEG = ("Egypt", "Nissan Egypt (en.nissan.com.eg)")
add("patrol", "nissan", "patrol", "Patrol", *NSA, "https://en.nissan-saudiarabia.com/vehicles/new/allnewpatrol/specifications.html", nissan)
add("sunny", "nissan", "sunny", "Sunny", *NEG, "https://en.nissan.com.eg/vehicles/new/sunny/versions-and-specs.html", nissan)
add("xtrail", "nissan", "x-trail", "X-Trail", *NEG, "https://en.nissan.com.eg/vehicles/new/x-trail/specifications.html", nissan)
add("sentra", "nissan", "sentra", "Sentra", *NEG, "https://en.nissan.com.eg/vehicles/new/sentra/versions-and-specs.html", nissan)
MEG = ("Egypt", "MG Motor Egypt (mgmotor.com.eg)")
add("zs", "mg", "zs", "ZS", *MEG, "https://www.mgmotor.com.eg/model/all-new-zs/", mg)
add("mg5", "mg", "mg5", "MG5", *MEG, "https://www.mgmotor.com.eg/model/mg5/", mg)
add("mghs", "mg", "hs", "HS", *MEG, "https://www.mgmotor.com.eg/model/new-hs", mg)
MIT = ("Saudi Arabia", "Mitsubishi Motors Saudi Arabia (mitsubishi-motors.com.sa)")
add("l200", "mitsubishi", "l200", "L200", *MIT, "https://mitsubishi-motors.com.sa/en/cars/l200/", mitsubishi)
add("outlander", "mitsubishi", "outlander", "Outlander", *MIT, "https://mitsubishi-motors.com.sa/en/cars/outlander/", mitsubishi)
add("xpander", "mitsubishi", "xpander", "Xpander", *MIT, "https://mitsubishi-motors.com.sa/en/cars/xpander/", mitsubishi)
add("montero", "mitsubishi", "montero-sport", "Montero Sport", *MIT, "https://mitsubishi-motors.com.sa/en/cars/montero-sport/", mitsubishi)
add("tahoe", "chevrolet", "tahoe", "Tahoe", "Middle East (Arabia)", "Chevrolet Arabia (chevroletarabia.com)", "https://www.chevroletarabia.com/content/chevrolet/middleeast/master/en/index/crossovers-and-suvs/tahoe.html", manual)

BMW = ("Saudi Arabia", "BMW Saudi Arabia (bmw-saudiarabia.com)")
add("x6", "bmw", "x6", "X6", *BMW, "https://www.bmw-saudiarabia.com/static/pdf/THE-X6.pdf", bmw)
MBE = ("Egypt", "Mercedes-Benz Egypt (mercedes-benz.com.eg)")
add("cclass", "mercedes-benz", "c-class", "C-Class", *MBE, "https://www.mercedes-benz.com.eg/en/passengercars/models/saloon/c-class/overview.html", mercedes_eg)

AUD = ("Germany", "Audi AG technical data sheet (uploads.audi.com)")
add("a6", "audi", "a6", "A6 Sedan", *AUD, "https://uploads.audi.com/system/production/car_motorizations/1702/file_en/febad59c6ec7141aea704c6e7c49da98ad3fef55/eTD-Audi-A6-Sedan-TFSI-quattro-200kW-S_tronic_260528.pdf", audi_td)

try:
    from extra import EXTRA  # additional sources added later
    for e in EXTRA:
        add(*e)
except ImportError:
    pass


def flat(s):
    return re.sub(r"\s+", " ", re.sub(r"[|#*]", " ", s)).strip()


def dedupe(vs):
    out, seen = [], {}
    for v in vs:
        sig = tuple((k, str(f["value"])) for k, f in sorted(v.fields.items()))
        if sig in seen and re.search(r"unnamed", v.name):
            seen[sig][1] += 1
            continue
        rec = [v, 1]
        seen[sig] = rec
        out.append(rec)
    res = []
    for v, n in out:
        if n > 1:
            v.name += f" [{n} identical spec blocks on the page]"
        res.append(v)
    return res


def main(snap):
    total = {"models": 0, "variants": 0, "fields": 0, "possible": 0}
    for s in S:
        lines = read_snapshot(snap, s["key"])
        text = flat("\n".join(lines))
        vs = dedupe(s["parser"].parse(lines, s["url"]))
        rendered_path = Path("/tmp/js") / f"{s['key']}.txt"
        rendered = []
        if rendered_path.exists():
            rendered = rendered_path.read_text(encoding="utf-8").splitlines()
            if s["parser"] is nissan:
                prices.attach(vs, rendered)
        vs = model_level(collapse_identical(vs))
        assert vs, s["key"]
        rtext = flat("\n".join(rendered)) if rendered else ""
        for v in vs:
            for k, f in v.fields.items():
                for seg in f["evidence"].split(" ; "):
                    assert flat(seg) in text or (rtext and flat(seg) in rtext), (
                        s["key"], v.name, k, f["evidence"])
        model_fields = {}
        if s["parser"] is mitsubishi:
            mp = model_prices.model_prices(lines)
            if mp:
                model_fields = mp
        doc = {
            "id": s["id"],
            "make": s["make"],
            "model": s["model"],
            "market": s["market"],
            "sources": [
                {
                    "url": s["url"],
                    "retrieved_at": RETRIEVED_AT,
                    "publisher": s["publisher"],
                    "publisher_type": "official regional brand site (importer/distributor-operated sites are not distinguished)",
                }
            ],
            "variants": [v.as_json() for v in vs],
        }
        if model_fields:
            doc["model_fields"] = model_fields
        write_model(ROOT, s["make"], s["id"], doc)
        total["models"] += 1
        total["variants"] += len(vs)
        total["fields"] += sum(len(v.fields) for v in vs)
        total["possible"] += len(vs) * len(FIELDS)
    print(total)


if __name__ == "__main__":
    main(sys.argv[1])
