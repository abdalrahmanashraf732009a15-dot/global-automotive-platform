#!/usr/bin/env python3
"""Parse cached auto-data.net version pages into per-year spec sets for the 200 entries."""
import json, os, re, html, glob

CACHE = '/tmp/crawl/cache'
BASE = 'https://www.auto-data.net'


def text(x):
    x = re.sub(r'<span class="val2">.*?</span>', '', x, flags=re.S)
    x = re.sub(r'<sup>.*?</sup>', '', x, flags=re.S)
    return ' '.join(html.unescape(re.sub(r'<[^>]+>', ' ', x)).split())


def parse_page(path):
    h = open(path, encoding='utf-8', errors='ignore').read()
    t = re.search(r'<title>([^<]*)', h)
    title = html.unescape(t.group(1)) if t else ''
    pairs = {}
    for m in re.finditer(r'<div class="par">(.*?)</div>\s*<div class="val">(.*?)</div>', h, re.S):
        k, v = text(m.group(1)), text(m.group(2))
        if k and k not in pairs:
            pairs[k] = v
    url = '/' + os.path.basename(path)[:-5].replace('_', '/')
    return title, pairs, url


def num(s):
    if not s:
        return None
    m = re.search(r'-?\d[\d,\.]*', s)
    if not m:
        return None
    v = m.group(0).replace(',', '')
    try:
        return float(v) if '.' in v else int(v)
    except ValueError:
        return None


def build(pairs):
    def g(*keys):
        for k in keys:
            for kk in pairs:
                if kk.strip().lower() == k.strip().lower():
                    return pairs[kk]
        for k in keys:
            for kk in pairs:
                if kk.lower().startswith(k.lower()):
                    return pairs[kk]
        return None
    body = g('Body type')
    seats = num(g('Seats'))
    doors = num(g('Doors'))
    out = {
        'body': (body.split(',')[0].strip() if body else None),
        'seats': seats,
        'doors': doors,
        'power_hp': num(g('Power')),
        'power_note': g('Power'),
        'torque_nm': num(g('Torque')),
        'torque_note': g('Torque'),
        'engine_displacement_cc': num(g('Engine displacement')),
        'cylinders': num(g('Number of cylinders')),
        'engine_layout': g('Engine configuration'),
        'engine_code': g('Engine Model/Code'),
        'engine_aspiration': g('Engine aspiration'),
        'fuel_type': g('Fuel Type'),
        'acceleration_0_100_s': num(g('Acceleration 0 - 100 km/h')),
        'top_speed_kmh': num(g('Maximum speed')),
        'weight_kg': num(g('Kerb Weight')),
        'length_mm': num(g('Length')),
        'width_mm': num(g('Width')),
        'height_mm': num(g('Height')),
        'wheelbase_mm': num(g('Wheelbase')),
        'transmission': g('Number of gears and type of gearbox'),
        'drivetrain': g('Drive wheel'),
        'start_year': num(g('Start of production')),
        'end_year': num(g('End of production')),
        'generation': g('Generation'),
        'modification': g('Modification (Engine)'),
    }
    return {k: v for k, v in out.items() if v not in (None, '')}


def main():
    pages = {}
    for p in glob.glob(CACHE + '/en_*.html'):
        b = os.path.basename(p)
        if not re.search(r'-\d+hp(-[a-z0-9]+)?-\d+\.html$', b):
            continue
        title, pairs, url = parse_page(p)
        if not pairs:
            continue
        rec = build(pairs)
        rec['title'] = title.split('|')[0].strip()
        rec['source'] = BASE + url
        pages[url] = rec
    json.dump(pages, open('/tmp/crawl/parsed.json', 'w'), indent=1, ensure_ascii=False)
    print('parsed pages', len(pages))
    withyear = sum(1 for r in pages.values() if r.get('start_year'))
    print('with start_year', withyear)


if __name__ == '__main__':
    main()
