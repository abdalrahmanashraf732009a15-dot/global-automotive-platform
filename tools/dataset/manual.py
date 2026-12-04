"""Hand-entered models: only where a page has no parseable table. Evidence is still verified against the snapshot."""
from common import Variant


def parse(lines, url):
    v = Variant("model-level (page lists no per-trim spec table)", url)
    v.put("engine_description", "Available 5.3L & 6.2L V8", "V8 Engine Available 5.3L & 6.2L")
    v.put("torque_nm", 623.7, "623.7 Nm Max available torque", "Nm")
    v.put("transmission", "10-speed automatic", "5.3L EcoTec3 V8 engine with Dynamic Fuel Management and 10-speed automatic transmission")
    return [v]
