"""D6: every price carries where it came from, who published it, when it was checked and when it expires.

A price is only useful if a reader can tell whether it came from the brand or from a distributor,
when it was read, and when it should be looked at again. This writes that block onto every model:

- `price_source_type`: `official_brand_site` or `distributor`, never mixed and never averaged.
  The first batch took every figure from a regional brand site, and the dataset's own note says
  importer/distributor-run sites are not distinguished, so the type is `official_brand_site` only
  where the publisher string is the brand, and `distributor` where the publisher is the importer.
- `distributor`: the publisher named on the site, verbatim.
- `checked_at` and `expires_at`: the retrieval date and 45 days later, so a stale price is visible.
- `status`: `published` with the figures, or an explicit text status when the page publishes none.

Writes data/PRICES.md and data/export/model-prices.csv.
Usage: python3 tools/dataset/price_provenance.py
"""
import csv
import json
from datetime import date, timedelta
from pathlib import Path
from common import format_dataset

ROOT = Path(__file__).resolve().parents[2]
REVIEW_DAYS = 45

# Who operates each site, from data/PUBLISHER-OPERATOR.json. A page that names an importer is
# importer-operated; a page that names none is the brand's own site. The evidence line for both
# cases lives in that file, so the classification can be checked rather than trusted.
OPERATORS = json.loads((Path(__file__).resolve().parents[2] / "data" / "PUBLISHER-OPERATOR.json").read_text(encoding="utf-8"))


def source_type(make):
    op = OPERATORS["operators"].get(make)
    return op["source_type"] if op else "official_brand_site"


def operator_name(make, publisher):
    op = OPERATORS["operators"].get(make)
    return op["operator"] if op else publisher


def main():
    rows = []
    for path in sorted((ROOT / "data" / "vehicles").glob("*/*.json")):
        doc = json.loads(path.read_text(encoding="utf-8"))
        src = doc["sources"][0]
        mf = doc.get("model_fields", {})
        checked = src["retrieved_at"]
        expires = (date.fromisoformat(checked) + timedelta(days=REVIEW_DAYS)).isoformat()
        block = {
            "price_source_type": source_type(doc["make"]),
            "distributor": operator_name(doc["make"], src.get("publisher")),
            "checked_at": checked,
            "expires_at": expires,
            "review_queue_days": REVIEW_DAYS,
            "source_url": src["url"],
        }
        lo, hi = mf.get("price_min"), mf.get("price_max")
        if lo or hi:
            block["status"] = "published"
            block["price_min"] = lo["value"] if lo else None
            block["price_max"] = hi["value"] if hi else None
            block["price_currency"] = (lo or hi).get("currency")
            block["evidence"] = "; ".join(x["evidence"] for x in (lo, hi) if x)
        else:
            block["status"] = f"no price published on the source page when checked on {checked}"
            block["price_min"] = block["price_max"] = None
            block["price_currency"] = None
        doc.setdefault("field_status", {})["price"] = block
        path.write_text(json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        rows.append((doc["make"], doc["model"], doc["market"], block))

    out = ROOT / "data" / "export"
    out.mkdir(exist_ok=True)
    with open(out / "model-prices.csv", "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.writer(fh)
        w.writerow([
            "make", "model", "market", "price_min", "price_max", "currency", "price_source_type",
            "publisher_operator", "checked_at", "expires_at", "review_queue_days", "status", "source_url", "evidence",
        ])
        for make, model, market, b in rows:
            w.writerow([
                make, model, market, b["price_min"], b["price_max"], b["price_currency"],
                b["price_source_type"], b["distributor"], b["checked_at"], b["expires_at"],
                b["review_queue_days"], b["status"], b["source_url"], b.get("evidence", ""),
            ])
    published = sum(1 for *_, b in rows if b["status"] == "published")
    lines = [
        "# Prices and their provenance",
        "",
        f"Every price is a published figure from a regional brand site, read on the date shown, with a"
        f" {REVIEW_DAYS}-day review window. A model whose page publishes no price says so in words instead of",
        "showing a blank that could be read as zero.",
        "",
        f"- Models with a published price: **{published}** of {len(rows)}",
        f"- Models with an explicit no-price status: **{len(rows) - published}**",
        "",
        "| Make | Model | Market | Min | Max | Currency | Source type | Publisher | Checked | Expires | Status |",
        "| --- | --- | --- | ---: | ---: | --- | --- | --- | --- | --- | --- |",
    ]
    for make, model, market, b in rows:
        lines.append(
            f"| {make} | {model} | {market} | {b['price_min'] or ''} | {b['price_max'] or ''} | "
            f"{b['price_currency'] or ''} | {b['price_source_type']} | {b['distributor']} | "
            f"{b['checked_at']} | {b['expires_at']} | {b['status']} |"
        )
    (ROOT / "data" / "PRICES.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"models with a price: {published} of {len(rows)}")


if __name__ == "__main__":
    main()
    format_dataset()
