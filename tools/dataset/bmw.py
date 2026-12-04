"""BMW Saudi Arabia (bmw-saudiarabia.com): brochure PDFs, hand-entered.

The Saudi site publishes its technical data inside the model brochure PDF, and the
brochure's technical-data tables do not survive text extraction, so the fields below are
hand-entered from the brochure text. Evidence is still verified against the snapshot by
collect.py, the same as manual.py. Anything the brochure does not state in text stays out
of the row and lands in "unavailable".
"""
from common import Variant


def parse(lines, url):
    v = Variant("M50i", url)
    engine = "M TwinPower Turbo 8-cylinder petrol engine with 390 kW (530 hp) and 750 Nm torque"
    v.put("engine_description", "M TwinPower Turbo 8-cylinder petrol engine", engine)
    v.put("cylinders", 8, engine)
    v.put("power_hp", 530, "390 kW (530 hp)")
    v.put("power_basis", "engine", "390 kW (530 hp)")
    v.put("torque_nm", 750, "750 Nm torque")
    v.put("torque_basis", "engine", "750 Nm torque")
    v.put("acceleration_0_100_kph_s", 4.3, "Acceleration 0–100 km/h: 4.3 s", "s")
    v.put("top_speed_kph", 250, "Top speed: 250 3 km/h", "km/h")
    v.put("fuel_type", "Petrol", "petrol engine")
    v.put(
        "transmission",
        "8-speed Steptronic Sport",
        "8-speed Steptronic Sport trans mission with Launch Control",
    )
    v.put("drivetrain", "AWD", "BMW xDrive all-wheel drive system")
    return [v]
