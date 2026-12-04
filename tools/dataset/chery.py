"""Chery Egypt Tiggo 7 Pro: one flat spec block, trim not named."""
import re
from common import Variant


def parse(lines, url):
    text = " ".join(l.strip() for l in lines)
    text = re.sub(r"\s+", " ", text)
    v = Variant("spec block shown on page (trim name not shown)", url)
    for pat, field, conv, unit in [
        (r"Length \(mm\) ([\d,]+)", "length_mm", lambda s: int(s.replace(",", "")), "mm"),
        (r"Wheelbase \(mm\) ([\d,]+)", "wheelbase_mm", lambda s: int(s.replace(",", "")), "mm"),
        (r"Fuel Tank Capacity \(L\) (\d+)", "fuel_tank_l", int, "L"),
        (r"Drivetrain (FWD|AWD|4WD|RWD)", "drivetrain", str, None),
        (r"Engine Capacity \(L\) (\d\.\d)L ?T", "displacement_l", float, "L"),
        (r"Power \(HP/ ?RPM\) (\d+)/", "power_hp", int, "hp"),
        (r"Torque \(NM/ ?RPM\) (\d+)/", "torque_nm", int, "Nm"),
        (r"Transmission (CVT|AT|DCT|MT)\b", "transmission", str, None),
    ]:
        m = re.search(pat, text)
        if m:
            v.put(field, conv(m.group(1)), m.group(0), unit)
    return [v]
