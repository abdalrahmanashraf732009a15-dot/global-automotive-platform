"""Parser for MG Motor Egypt model pages: 'Power & Performance' markdown table, one column per grade."""
import re
from common import Variant, norm


def parse(lines, url):
    hdr = None
    rows = {}
    ev = {}
    inside = False
    for ln in lines:
        if ln.startswith("#### Power & Performance") and not hdr:
            inside = "wait"
            continue
        if inside == "wait" and ln.startswith("|") and hdr is None and ln.startswith("| |"):
            hdr = [c.strip() for c in ln.strip().strip("|").split("|")][1:]
            inside = True
            continue
        if inside is True:
            if not ln.startswith("|"):
                if ln.strip():
                    break
                continue
            if set(ln.replace("|", "").strip()) <= {"-", " "}:
                continue
            cells = [c.strip() for c in ln.strip().strip("|").split("|")]
            rows[cells[0]] = cells[1:]
            ev[cells[0]] = ln.strip()
    out = []
    for i, g in enumerate(hdr or []):
        v = Variant(g, url)
        for label, cells in rows.items():
            val = cells[i]
            e = ev[label]
            ll = label.lower()
            if ll == "engine":
                v.put("engine_description", val, e)
                m = re.search(r"(\d\.\d)L", val)
                if m:
                    v.put("displacement_l", float(m.group(1)), e, "L")
            elif ll.startswith("max power"):
                m = re.match(r"(\d+)", val)
                if m:
                    v.put("power_hp", int(m.group(1)), e, "hp")
            elif ll.startswith("max torque"):
                m = re.match(r"(\d+)", val)
                if m:
                    v.put("torque_nm", int(m.group(1)), e, "Nm")
            elif ll == "transmission":
                v.put("transmission", val, e)
        out.append(v)
    return out
