"""Attach prices the page publishes.

Nissan draws its price with JavaScript, so the plain page text has the label
"Starting Price" and no number. The rendered page text (a real browser, 2026-12-04)
carries the grade, the label and the figure. Nothing here is inferred: the grade name
is the one the page shows, and the figure is the one printed next to it.
"""
import re

CURRENCIES = ("SAR", "EGP", "AED", "KWD", "QAR", "OMR", "BHD", "USD")

PRICE_LINE = re.compile(r"^(" + "|".join(CURRENCIES) + r")\s?([\d,]{4,})$")
LABELS = ("Starting Price", "Starting from", "Starting at")


def _figure(line):
    m = PRICE_LINE.match(line.strip())
    if not m:
        return None, None
    return m.group(1), int(m.group(2).replace(",", ""))


def attach(variants, lines):
    """Match each variant name to the price block the page prints under that same name."""
    by_name = {v.name: v for v in variants}
    for i, raw in enumerate(lines):
        ln = raw.strip()
        cur, amount = _figure(ln)
        if cur is None:
            continue
        # walk back over the label to the grade line
        j = i - 1
        label = None
        while j >= 0 and i - j <= 3:
            back = lines[j].strip()
            if back in LABELS:
                label = back
                j -= 1
                continue
            break
        grade = None
        if label is None:
            # some pages print the grade and the figure with no label between them
            k = i - 1
            while k >= 0 and i - k <= 3:
                cand = lines[k].strip()
                if cand and not cand.startswith(("DOWNLOAD", "GET AN", "BOOK A", "SHOW")):
                    grade = cand
                    break
                k -= 1
            if grade in by_name:
                v = by_name[grade]
                ev = f"{grade} ; {ln}"
                v.put("price_min", amount, ev, cur, basis="single published price")
                v.put("price_max", amount, ev, cur, basis="single published price")
                v.put("price_currency", cur, ev)
                v.notes.append(f"price as published for this grade: {cur} {amount:,}")
            continue
        grade = None
        k = j
        while k >= 0 and j - k <= 3:
            cand = lines[k].strip()
            if cand and not cand.startswith(("DOWNLOAD", "GET AN", "BOOK A", "SHOW")):
                grade = cand
                break
            k -= 1
        if not grade:
            continue
        v = by_name.get(grade)
        if v is None:
            continue
        ev = f"{label} ; {ln}"
        v.put("price_min", amount, ev, cur, basis="single published price")
        v.put("price_max", amount, ev, cur, basis="single published price")
        v.put("price_currency", cur, ev)
        v.notes.append(f"price as published for this grade on {label.lower()}: {cur} {amount:,}")
    return variants
