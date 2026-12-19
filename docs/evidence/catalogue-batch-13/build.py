#!/usr/bin/env python3
"""Build batch-13 generation records: one record per generation, one spec set per model year.

Variant rule (owner, 19 Dec 18:33):
  - the generation record is the body style the list names; where the list is silent the
    coupe/sedan wins over cabriolet;
  - the higher-volume standard engine wins over a special edition;
  - the chosen variant and the reason are recorded in the record itself.
"""
import json, re, difflib

BODY_RANK = [
    ('coupe', 0), ('sedan', 1), ('saloon', 2), ('hatchback', 3), ('suv', 4),
    ('pickup', 5), ('estate', 6), ('mpv', 7), ('crossover', 8), ('wagon', 9),
    ('cabriolet', 20), ('convertible', 20), ('roadster', 20), ('targa', 21),
]


def norm(s):
    s = s.lower().replace('citroën', 'citroen').replace('–', '-')
    s = re.sub(r'\(.*?\)', '', s)
    s = re.sub(r'[^a-z0-9 /-]', ' ', s)
    return ' '.join(s.split())


def body_rank(body):
    b = norm(body or '')
    for key, rank in BODY_RANK:
        if key in b:
            return rank
    return 10


def expand_years(ys):
    """A range in the list means every model year in it, not just its two ends."""
    if len(ys) == 2 and ys[1] - ys[0] > 1:
        return list(range(ys[0], ys[1] + 1))
    return list(ys)


def load(plan_path, parsed_path):
    plan = json.load(open(plan_path))
    parsed = json.load(open(parsed_path))
    vers = []
    for url, r in parsed.items():
        if not r.get('start_year'):
            continue
        vers.append((r.get('title', ''), r, url))
    return plan, vers


def candidates(vers, make, model):
    out = []
    mk, md = norm(make), norm(model)
    for t, r, u in vers:
        nt = norm(t)
        if mk not in nt:
            continue
        # the model must appear as whole tokens in the page title (M4 must not match a Z4),
        # or the title's model part must be close to it
        tokens = set(md.split())
        title_tokens = set(nt.split())
        if not tokens <= title_tokens:
            head = ' '.join(nt.split()[:4])
            if difflib.SequenceMatcher(None, md, head).ratio() < 0.75:
                continue
        out.append((t, r, u))
    return out


def pick_generation(cands, years):
    """Group versions by their auto-data generation label; choose the one whose year
    coverage overlaps the list entry's years the most."""
    groups = {}
    for t, r, u in cands:
        groups.setdefault(r.get('generation') or '', []).append((t, r, u))
    best = None
    for label, vs in groups.items():
        span = [(v[1].get('start_year') or 0, v[1].get('end_year') or 9999) for v in vs]
        cover = 0
        for y in years:
            if any(a <= y <= b for a, b in span):
                cover += 1
        # a coupe/sedan generation beats a cabriolet generation covering the same years
        best_body = min(body_rank(v[1].get('body')) for v in vs)
        key = (cover, -best_body, len(vs))
        if best is None or key > best[0]:
            best = (key, label, vs)
    return (best[1], best[2]) if best else (None, [])


def build(plan_path='/tmp/cars/plan520.json', parsed_path='/tmp/crawl/parsed.json',
          out_path='/tmp/crawl/records13.json'):
    plan, vers = load(plan_path, parsed_path)
    recs = []
    for p in plan[:200]:
        years = expand_years(p['years'] or [])
        cands = candidates(vers, p['make'], p['model'])
        label, group = pick_generation(cands, years)
        sets, missing = [], []
        for y in years:
            cov = [(t, r, u) for t, r, u in group
                   if (r.get('start_year') or 0) <= y <= (r.get('end_year') or 9999)]
            if not cov:
                missing.append(y)
                continue
            # body preference, then the standard engine (most production years), then lower power
            cov.sort(key=lambda c: (
                body_rank(c[1].get('body')),
                -((c[1].get('end_year') or c[1].get('start_year') or 0) - (c[1].get('start_year') or 0)),
                c[1].get('power_hp') or 0,
            ))
            t, r, u = cov[0]
            f = {k: v for k, v in r.items() if k not in ('title', 'source')}
            f.update({
                'year': y,
                'version': r.get('modification'),
                'source': r.get('source'),
                'source_title': t,
                'variants_that_year': len(cov),
                'variant_rule': 'body rank %d, standard engine, lowest power among equals'
                                % body_rank(r.get('body')),
            })
            sets.append(f)
        recs.append({
            'n': p['n'],
            'make': p['make'],
            'model': p['model'],
            'year_text': p['year_text'],
            'years': years,
            'has_3d': bool(p['star']),
            'generation': label,
            'photo_state': 'owner-render-pending-provenance',
            'spec_sets': sets,
            'missing_years': missing,
            'source_candidates': len(cands),
            'status': 'complete' if sets and not missing else ('partial' if sets else 'unsourced'),
        })
    json.dump(recs, open(out_path, 'w'), indent=1, ensure_ascii=False)
    tot = sum(len(r['years']) for r in recs)
    miss = sum(len(r['missing_years']) for r in recs)
    print('records', len(recs), '| years', tot, '| sourced', tot - miss, '| missing', miss)
    print('complete', sum(1 for r in recs if r['status'] == 'complete'),
          '| partial', sum(1 for r in recs if r['status'] == 'partial'),
          '| unsourced', sum(1 for r in recs if r['status'] == 'unsourced'))
    return recs


if __name__ == '__main__':
    build()
