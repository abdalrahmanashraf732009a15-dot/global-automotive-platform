#!/usr/bin/env python3
"""Import the published VISION catalog rows (Egypt + GCC, ten brands) into the repo's canonical dataset shape.

Rules applied:
  * a field enters only when its value can be quoted from the source text we fetched
    (evidence line must exist); everything else is listed in not_recorded
  * one record per (make, model, market); the previous repo record becomes a history line
  * no schema extension: labels with no canonical field are dropped and documented
"""
import json, os, re, pathlib, unicodedata, sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from common import FIELDS  # noqa

SRC = pathlib.Path(os.environ.get('CATALOG_JSON', '/downloads/vision-file/src/vehicles.json'))
REPO = pathlib.Path(__file__).resolve().parents[2]
OUT = REPO / 'data/vehicles'
PAGES = pathlib.Path(os.environ.get('PAGE_TEXT_DIR', '/tmp/pages'))
PT2 = pathlib.Path(os.environ.get('PAGE_TEXT_DIR_2', '/tmp/pt2'))

MARKET = {'مصر': 'Egypt', 'السعودية': 'Saudi Arabia', 'الإمارات': 'United Arab Emirates', 'عُمان': 'Oman'}
MAKE_SLUG = {'Mercedes-Benz': 'mercedes-benz', 'BMW': 'bmw', 'MG': 'mg', 'Audi': 'audi', 'Chery': 'chery',
             'Chevrolet': 'chevrolet', 'Lexus': 'lexus', 'Mitsubishi': 'mitsubishi', 'Nissan': 'nissan', 'Toyota': 'toyota'}
MARKET_SUFFIX = {'Egypt': 'eg', 'Saudi Arabia': 'sa', 'United Arab Emirates': 'ae', 'Oman': 'om'}

KEYWORDS = {
    'engine': ['engine', 'displacement', 'cc', 'cylinder', 'litre', 'liter', 'turbo', 'vvt', 'dohc'],
    'power': ['power', 'hp', 'ps', 'kw', 'حصان', 'كيلوواط'],
    'torque': ['torque', 'nm', 'نيوتن'],
    'transmission': ['transmission', 'gearbox', 'cvt', 'dct', 'torque converter', 'speed', 'سرعات'],
    'drivetrain': ['drive', 'awd', 'fwd', 'rwd', '4matic', '4x4', '4wd', 'دفع'],
    'dims': ['length', 'width', 'height', 'dimension', 'mm', 'أبعاد'],
    'wheelbase': ['wheelbase', 'wb'],
    'weight': ['kerb', 'weight', 'kg', 'وزن'],
    'tank': ['tank', 'fuel', 'litre', 'liter', 'خزان'],
    'boot': ['boot', 'luggage', 'cargo', 'trunk', 'أمتعة'],
    'accel': ['acceleration', '0-100', '0–100', '0 to 100', 'sec', 'ثانية'],
    'top': ['top speed', 'maximum speed', 'km/h', 'كم/س'],
    'seats': ['seating capacity', 'seats', 'مقاعد'],
    'cons': ['consumption', 'km/l', 'l/100', 'استهلاك'],
    'tyre': ['tyre', 'tire', 'wheel', 'rim', 'inch', 'r16', 'r17', 'r18', 'r19', 'r20', 'r21', 'r22'],
    'clearance': ['ground clearance', 'clearance', 'ride height'],
    'battery': ['battery', 'kwh', 'kw h'],
}


def load_text(ident):
    clean = PAGES / f'{ident}.clean.txt'
    if clean.is_file() and clean.stat().st_size > 500:
        return clean.read_text(errors='ignore')
    pt2 = PT2 / f'{ident}.txt'
    if pt2.is_file() and pt2.stat().st_size > 500:
        return pt2.read_text(errors='ignore')
    raw = PAGES / f'{ident}.txt'
    return raw.read_text(errors='ignore') if raw.is_file() else ''


def lines_of(text):
    out = []
    for l in text.split('\n'):
        l = re.sub(r'\s+', ' ', l).strip(' *|#>-')
        if 2 < len(l) < 400:
            out.append(l)
    return out


def num_variants(n):
    s = f'{n:,}'
    return {str(n), s, s.replace(',', '')}


BAD = ('http', 'www.', '![', '.jpg', '.png', '.webp', '<img', 'data-', '="', '&quot')


def _keyword_hit(low, keys):
    """Match every keyword on word boundaries, so 'drive' does not match 'driver'."""
    for k in keys:
        if re.search(r'(?<![a-z0-9])' + re.escape(k) + r'(?![a-z0-9])', low):
            return True
    return False


def _same_line_hit(low, keys):
    """Original same-line rule: short keywords on word boundaries, longer ones as substrings."""
    for k in keys:
        if len(k) <= 4:
            if re.search(r'(?<![a-z0-9])' + re.escape(k) + r'(?![a-z0-9])', low):
                return True
        elif k in low:
            return True
    return False


def find_evidence(lines, numbers, keys):
    """Return the first clean line that carries one of the numbers next to a field keyword.

    Some manufacturer pages (bmw-egypt.com) print the label on one line and the value on the
    next, so a second pass pairs an adjacent keyword line with a value line.
    """
    for l in lines:
        if len(l) > 240 or any(b in l for b in BAD):
            continue
        if not any(n in l for n in numbers):
            continue
        if _same_line_hit(l.lower(), keys):
            return l
    for i in range(len(lines) - 1):
        a, b = lines[i], lines[i + 1]
        # only a short label line followed by a short value line is a real label/value pair
        if len(a) > 60 or len(b) > 30 or not re.search(r'\d', b):
            continue
        if any(x in a for x in BAD) or any(x in b for x in BAD):
            continue
        if not _keyword_hit(a.lower(), keys):
            continue
        if any(n in b for n in numbers):
            return f'{a}: {b}'
    return None


def first_int(s):
    m = re.search(r'\d[\d,\.]*', s)
    if not m:
        return None
    raw = m.group(0).replace(',', '').rstrip('.')
    try:
        return float(raw) if '.' in raw else int(raw)
    except ValueError:
        return None


def parse_fields(label, value, lines):
    """Yield (field, value, evidence, unit) tuples for one catalog spec row."""
    v = value if isinstance(value, str) else str(value)
    out = []
    low = v.lower()

    def ev(numbers, key):
        return find_evidence(lines, numbers, KEYWORDS[key])

    if label == 'المحرك':
        nums = re.findall(r'\d[\d,]{2,}', v)
        cand = set()
        for n in nums:
            cand |= num_variants(int(n.replace(',', '')))
        e = ev(cand, 'engine')
        if e:
            out.append(('engine_description', v, e, None))
        m = re.search(r'([\d,]{3,})\s*سم³', v)
        if m:
            cc = int(m.group(1).replace(',', ''))
            e2 = find_evidence(lines, num_variants(cc), ['engine'])
            if e2:
                out.append(('displacement_cc', cc, e2, 'cc'))
        m = re.search(r'(\d)\s*أسطوانات', v)
        if m:
            e3 = find_evidence(lines, {m.group(1)}, ['cylinder', 'engine'])
            if e3:
                out.append(('cylinders', int(m.group(1)), e3, None))

    elif label == 'القوة':
        hp = re.findall(r'(\d[\d,]*)\s*(?:حصان|حصانًا|hp|HP)', v)
        kw = re.findall(r'(\d[\d,\.]*)\s*كيلوواط', v)
        numbers = set()
        for x in hp + kw:
            numbers |= num_variants(int(x.replace(',', '').replace('.', '')))
        e = ev(numbers, 'power')
        comb = re.search(r'\(\s*(\d[\d,]*)\s*\+\s*\d[\d,]*\s*(?:حصان|hp|HP)', v)
        if comb:
            hp = [comb.group(1)] + hp
        if hp and e:
            val = max(int(x.replace(',', '')) for x in hp)
            out.append(('power_hp', val, e, 'hp'))
            out.append(('power_basis', 'combined' if ('+' in v) else 'engine', e, None))
        elif kw and e:
            val = int(max(float(x.replace(',', '')) for x in kw))
            out.append(('power_ps', val, e, 'kW'))

    elif label == 'العزم':
        m = re.search(r'(\d[\d,]*)\s*نيوتن', v)
        if m:
            val = int(m.group(1).replace(',', ''))
            e = find_evidence(lines, num_variants(val), KEYWORDS['torque'])
            if e:
                out.append(('torque_nm', val, e, 'Nm'))
                out.append(('torque_basis', 'combined' if '+' in v else 'engine', e, None))

    elif label == 'ناقل الحركة':
        nums = {n for n in re.findall(r'\d+', v)}
        e = find_evidence(lines, nums, KEYWORDS['transmission']) if nums else None
        if not e:
            e = find_evidence(lines, {'CVT', 'DCT', 'AT', 'MT'}, KEYWORDS['transmission'])
        if e:
            out.append(('transmission', v, e, None))

    elif label == 'الدفع':
        e = find_evidence(lines, {'AWD', 'FWD', 'RWD', '4MATIC', '4x4', '4WD', 'front', 'rear', 'all-wheel'}, KEYWORDS['drivetrain'])
        if e:
            out.append(('drivetrain', v, e, None))

    elif label == 'الطول × العرض × الارتفاع':
        m = re.search(r'([\d,]{3,})\s*[×x]\s*([\d,]{3,})\s*[×x]\s*([\d,]{3,})', v)
        if m:
            L, W, H = (int(g.replace(',', '')) for g in m.groups())
            for f, val, k in (('length_mm', L, 'dims'), ('width_body_mm', W, 'dims'), ('height_mm', H, 'dims')):
                e = find_evidence(lines, num_variants(val), KEYWORDS[k])
                if e:
                    if f == 'width_body_mm' and 'mirror' in e.lower():
                        out.append(('width_with_mirrors_mm', val, e, 'mm'))
                    else:
                        out.append((f, val, e, 'mm'))

    elif label == 'قاعدة العجلات':
        val = first_int(v)
        if val:
            e = find_evidence(lines, num_variants(val), KEYWORDS['wheelbase'])
            if e:
                out.append(('wheelbase_mm', val, e, 'mm'))

    elif label == 'الوزن بدون حمولة':
        val = first_int(v)
        if val:
            e = find_evidence(lines, num_variants(val), KEYWORDS['weight'])
            if e:
                out.append(('kerb_weight_kg', val, e, 'kg'))

    elif label == 'خزان الوقود':
        val = first_int(v)
        if val:
            e = find_evidence(lines, num_variants(val), KEYWORDS['tank'])
            if e:
                out.append(('fuel_tank_l', val, e, 'L'))

    elif label == 'مساحة الأمتعة':
        val = first_int(v)
        if val:
            e = find_evidence(lines, num_variants(val), KEYWORDS['boot'])
            if e:
                out.append(('boot_capacity_l', val, e, 'L'))

    elif label == 'الاستهلاك المنشور':
        if 'كم/لتر' in v:
            val = first_int(v)
            if val:
                e = find_evidence(lines, num_variants(val), KEYWORDS['cons'])
                if e:
                    out.append(('fuel_consumption_km_per_l', val, e, 'km/L'))
        # l/100 km has no canonical field

    elif label == 'الأداء':
        m = re.search(r'(\d[\d,\.]*)\s*ثانية', v)
        if m:
            val = float(m.group(1).replace(',', ''))
            e = find_evidence(lines, num_variants(int(val)) | {m.group(1)}, KEYWORDS['accel'])
            if e:
                out.append(('acceleration_0_100_kph_s', val, e, 's'))
        m = re.search(r'القصوى\s*(\d[\d,]*)', v)
        if m:
            val = int(m.group(1).replace(',', ''))
            e = find_evidence(lines, num_variants(val), KEYWORDS['top'])
            if e:
                out.append(('top_speed_kph', val, e, 'km/h'))

    elif label == 'الإطارات':
        m = re.search(r'(\d{3}\s*/\s*\d{2}\s*R\s*\d{2})', v.replace(' ', ''))
        if m:
            size = re.sub(r'\s+', '', m.group(1))
            pair = size.split('R')[0]
            inch = size.split('R')[1]
            e = find_evidence(lines, {size, pair}, KEYWORDS['tyre'])
            if not e:
                for l in lines:
                    if len(l) > 240 or any(b in l for b in ('http', 'www.', '![', '.jpg', '.png', 'data-', '="')):
                        continue
                    if pair in l.replace(' ', '') and re.search(r'(?<![0-9])' + inch + r'(?![0-9])', l):
                        e = l
                        break
            if e:
                out.append(('tyre_size', size, e, None))
        m2 = re.search(r'R\s*(\d{2})', v.replace(' ', '')) or re.search(r'(\d{2})\s*بوصة', v)
        if m2:
            inch = int(m2.group(1))
            e2 = find_evidence(lines, {f'R{inch}', f'{inch} inch', f'{inch}\"', f'{inch} بوصة'}, KEYWORDS['tyre'])
            if e2:
                out.append(('wheel_size_in', inch, e2, 'in'))

    elif label == 'الخلوص الأرضي':
        val = first_int(v)
        if val:
            e = find_evidence(lines, num_variants(val), KEYWORDS['clearance'])
            if e:
                out.append(('ground_clearance_mm', val, e, 'mm'))

    elif label == 'البطارية':
        m = re.search(r'(\d[\d,\.]*)\s*كيلوواط', v)
        if m:
            val = float(m.group(1).replace(',', ''))
            e = find_evidence(lines, num_variants(int(val)) | {m.group(1)}, KEYWORDS['battery'])
            if e:
                out.append(('battery_kwh', val, e, 'kWh'))

    elif label == 'المقاعد':
        val = first_int(v)
        if val:
            e = find_evidence(lines, {str(val)}, KEYWORDS['seats'])
            if e:
                out.append(('seats', val, e, None))

    return out


def slugify(s):
    s = unicodedata.normalize('NFKD', s)
    s = re.sub(r'\(.*?\)', '', s)
    s = s.lower().strip()
    s = re.sub(r'[^a-z0-9]+', '-', s).strip('-')
    return s


def main():
    rows = json.load(open(SRC))
    existing = {}
    for f in (REPO / 'data/vehicles').glob('*/*.json'):
        d = json.load(open(f))
        existing[(d['make'], slugify(d['model']), d['market'])] = f

    report = []
    for m in rows:
        make = MAKE_SLUG[m['make']]
        market = MARKET[m['market']]
        text = load_text(m['id'])
        lines = lines_of(text)
        variants = []
        field_count = 0
        for v in m['variants']:
            fields = {}
            equipment = []
            for spec in v['specs']:
                if spec['label'] == 'التجهيزات':
                    for item in [x.strip() for x in str(spec['value']).split('؛') if x.strip()]:
                        tokens = {w for w in re.findall(r'[A-Za-z][A-Za-z0-9\-\.]{2,}', item)}
                        tokens |= {x for x in re.findall(r'\d{2,}', item)}
                        e = find_evidence(lines, tokens, ['feature', 'equipment', 'standard', 'abs', 'airbag', 'camera', 'screen', 'cruise', 'sensor', 'led', 'tire', 'tpms']) if tokens else None
                        if e:
                            equipment.append({'value': item, 'source_url': m['source'], 'retrieved_at': '2026-12-10', 'evidence': e})
                    continue
                for fname, val, evidence, unit in parse_fields(spec['label'], spec['value'], lines):
                    if fname in fields:
                        continue
                    entry = {'value': val, 'source_url': m['source'], 'retrieved_at': '2026-12-10', 'evidence': evidence}
                    if unit:
                        entry['unit'] = unit
                    fields[fname] = entry
            missing = [f for f in FIELDS if f not in fields]
            rec_v = {'name': v['name'], 'fields': fields, 'unavailable': [], 'not_recorded': missing}
            if equipment:
                rec_v['equipment'] = equipment
            variants.append(rec_v)
            field_count += len(fields)

        rec = {
            'id': slugify(m['model']),
            'make': make,
            'model': m['model'],
            'market': market,
            'body_style_note': m.get('kind'),
            'sources': [{
                'url': m['source'],
                'retrieved_at': '2026-12-10',
                'publisher': m['sourceType'],
                'publisher_type': 'official regional brand site or importer/dealer site (not distinguished)'
                              if 'Contactcars' not in m['sourceType'] else 'independent market reference (not an official source)',
            }],
            'catalog_note': m.get('note'),
            'variants': variants,
        }
        prev = existing.get((make, slugify(m['model']), market))
        if prev:
            old = json.load(open(prev))
            rec['history'] = [{
                'superseded_record': str(prev.relative_to(REPO)),
                'superseded_sources': [s.get('url') for s in old.get('sources', [])],
                'superseded_retrieved_at': [s.get('retrieved_at') for s in old.get('sources', [])],
                'superseded_variants': len(old.get('variants', [])),
                'reason': 'same make+model+market; replaced by the 2026-12-10/11 re-read of the manufacturer page',
            }]
        # filename: keep repo name when same model+market, else suffix by market
        fname = slugify(m['model'])
        if prev:
            path = prev
        else:
            same_name = [f for (mk, md, mkt), f in existing.items() if mk == make and md == fname]
            if same_name:
                path = same_name[0].with_name(f'{fname}-{MARKET_SUFFIX[market]}.json')
            else:
                path = REPO / 'data/vehicles' / make / f'{fname}.json'
        rec['id'] = path.stem
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(rec, ensure_ascii=False, indent=2) + '\n')
        report.append((m['id'], str(path.relative_to(REPO)), len(variants), field_count, len(lines)))

    print(f'{"id":28s} {"path":44s} var fld lines')
    for r in sorted(report):
        print(f'{r[0]:28s} {r[1]:44s} {r[2]:3d} {r[3]:4d} {r[4]:5d}')
    print('total models', len(report), 'fields with evidence', sum(r[3] for r in report))


if __name__ == '__main__':
    main()
