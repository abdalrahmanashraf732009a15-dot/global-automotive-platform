"""Mitsubishi publishes a price table in the page text, one line per trim.

The order of that table cannot be tied reliably to the spec blocks, so the prices are
recorded at model level as price_min and price_max with that note, never attached to a
single variant by page order.
"""
import re

LINE = re.compile(r"^(?P<name>.+?)\s(?P<price>\d{2,3},\d{3})\s+The price includes")

NOTE = "page publishes one price per trim in a table whose order cannot be tied reliably to the spec blocks; the range is recorded at model level and no price is attached to a single variant"


def model_prices(lines):
    hits = []
    for raw in lines:
        m = LINE.match(raw.strip())
        if m:
            hits.append((m.group("name"), int(m.group("price").replace(",", "")), raw.strip()))
    if not hits:
        return None
    hits.sort(key=lambda h: h[1])
    lo = hits[0]
    hi = hits[-1]
    out = {}
    out["price_min"] = {"value": lo[1], "currency": "SAR", "evidence": lo[2], "trim": lo[0], "note": NOTE}
    out["price_max"] = {"value": hi[1], "currency": "SAR", "evidence": hi[2], "trim": hi[0], "note": NOTE}
    out["price_currency"] = {"value": "SAR", "evidence": lo[2], "note": NOTE}
    out["trims_priced"] = len(hits)
    return out
