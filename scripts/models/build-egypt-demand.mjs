/**
 * The Egypt demand ranking, rebuilt from its raw harvest (WP60).
 *
 * Two inputs, both committed: the Hatla2ee harvest of 17 Dec 2026
 * (data/models/egypt-demand-raw-hatla2ee-2026-12-17.json) and the constants below.
 * Running it twice produces the same bytes, because generated_at comes from the
 * harvest's own date rather than from the clock. The pre-2010 enthusiast tier lives
 * here, in the source, so a regeneration cannot drop it.
 *
 * Run: node scripts/models/build-egypt-demand.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';

const RAW = 'data/models/egypt-demand-raw-hatla2ee-2026-12-17.json';
const DEALER = 'data/models/egypt-dealer-catalogue-names-2026-12-17.json';
const OUT = 'data/models/egypt-demand-500.json';

/* Display names for the marketplace's URL slugs. */
const BRAND = {
  'volks-wagen': 'Volkswagen',
  mercedes: 'Mercedes-Benz',
  'alpha-romeo': 'Alfa Romeo',
  'moris-garage': 'MG',
  'morris-garage': 'MG',
  'ssang-yong': 'SsangYong',
  'land-rover': 'Land Rover',
  byd: 'BYD',
  mg: 'MG',
  gmc: 'GMC',
  jac: 'JAC',
  mini: 'MINI',
  bmw: 'BMW',
  baic: 'BAIC',
  dfsk: 'DFSK',
  seat: 'SEAT',
  cupra: 'CUPRA',
  rox: 'ROX',
  aito: 'Aito',
  citroen: 'Citroen',
  skoda: 'Skoda',
};
const MODEL_FIX = {
  'corolla-cross': 'Corolla Cross',
  'land-cruiser': 'Land Cruiser',
  'land-cruiser-prado': 'Land Cruiser Prado',
  'grand-cherokee': 'Grand Cherokee',
  '3-series': '3 Series',
  '5-series': '5 Series',
  '7-series': '7 Series',
  'c-class': 'C-Class',
  'e-class': 'E-Class',
  's-class': 'S-Class',
  x1: 'X1',
  x3: 'X3',
  x5: 'X5',
  x6: 'X6',
  'tiggo-4-pro': 'Tiggo 4 Pro',
  'tiggo-7': 'Tiggo 7',
  'tiggo-8': 'Tiggo 8',
  'arrizo-5': 'Arrizo 5',
  'arrizo-6': 'Arrizo 6',
  mg5: 'MG5',
  mg6: 'MG6',
  'mg-zs': 'MG ZS',
  'mg-rx5': 'MG RX5',
  'mg-hs': 'MG HS',
  't-60': 'T60',
  't-70': 'T70',
  't-90': 'T90',
  't-series': 'T-Series',
};

/* Egyptian new-car sales, model order only, 2025. Per-model units are not published. */
const SALES_SOURCE =
  'https://bestsellingcarsblog.com/2026/02/egypt-full-year-2025-nissan-sunny-threepeats-at-1-in-market-back-up-68-8/';
const SALES_2025 = [
  ['nissan', 'sunny'],
  ['chevrolet', 't-series'],
  ['hyundai', 'elantra'],
  ['chevrolet', 'optra'],
  ['mg', 'zs'],
  ['chery', 'tiggo 4 pro'],
  [null, null],
  ['chery', 'arrizo 5'],
  ['chery', 'tiggo 7'],
  ['mg', 'mg5'],
];

const WEIGHTS = { sales_score: 0.3, marketplace_score: 0.5, dealer_score: 0.2 };
const YEAR_MIN = 2010;
const YEAR_MAX = 2027;

/* The pre-2010 tier, ranked on documented Egyptian modification activity. Sources dated. */
const ENTHUSIAST_TIER = {
  note:
    'Pre-2010 youth-modified cars, kept as a separate tier and ranked by the strength of the ' +
    'Egyptian modification scene, not by marketplace volume. Evidence is named sources with URLs and dates; ' +
    'a model with no named source is listed as unevidenced rather than ranked on a guess.',
  ranking_rule:
    'named Egyptian sources (channels, forums, groups, shops) that document building or modifying the model, most first',
  ranked: [
    {
      rank: 1,
      make: 'Fiat',
      model: '128',
      years: '1970s-2000s',
      strength: 'documented',
      named_sources: [
        {
          name: 'e7na.roo7.biz - "طريقة تحديث الفيات 128 والتعديل فيها"',
          url: 'https://e7na.roo7.biz/t71-topic',
          date_read: '2026-12-17',
          what: 'Egyptian community thread dedicated to modifying the 128',
        },
        {
          name: 'aswanicars.yoo7.com - "طرق تظبيط الفيات 128 والتعديل فيها حصريا"',
          url: 'https://aswanicars.yoo7.com/t70-topic',
          date_read: '2026-12-17',
          what: 'Egyptian forum thread on tuning the 128',
        },
      ],
      marketplace_context: {
        listings: 38,
        year_range: '1985-2008',
        source: 'Hatla2ee',
        date_read: '2026-12-17',
      },
    },
    {
      rank: 2,
      make: 'Lada',
      model: '2107',
      years: '1982-2014',
      strength: 'partial',
      named_sources: [
        {
          name: 'nilemotors.net - Lada 2107 modification thread',
          url: 'https://www.nilemotors.net/Nile/forum/',
          date_read: '2026-12-17',
          what: 'Egyptian Nile Motors thread listing the modifications to make to a Lada 2107',
        },
      ],
      marketplace_context: {
        listings: 17,
        year_range: '2005-2014',
        source: 'Hatla2ee',
        date_read: '2026-12-17',
      },
    },
    {
      rank: 3,
      make: 'Volkswagen',
      model: 'Golf 2',
      years: '1984-1992',
      strength: 'partial',
      named_sources: [
        {
          name: 'nilemotors.net - 2.0 2E engine swap thread',
          url: 'https://www.nilemotors.net/Nile/493306-2000cc-2e.html',
          date_read: '2026-12-17',
          what: 'Egyptian engine-swap thread of the kind the Golf 2 scene is built on',
        },
        {
          name: 'Almasry Alyoum - cheap cars for tuning projects',
          url: 'https://www.almasryalyoum.com/news/details/2865105',
          date_read: '2026-12-17',
          what: 'Egyptian press naming the Golf among cheap project cars',
        },
      ],
      marketplace_context: {
        listings: null,
        year_range: null,
        source: 'Hatla2ee',
        date_read: '2026-12-17',
      },
    },
    {
      rank: 4,
      make: 'Lada',
      model: '2105',
      years: '1980-2012',
      strength: 'partial',
      named_sources: [
        {
          name: 'nilemotors.net - Lada modification threads',
          url: 'https://www.nilemotors.net/Nile/forum/',
          date_read: '2026-12-17',
          what: 'same Egyptian Lada modification community as the 2107',
        },
      ],
      marketplace_context: {
        listings: 10,
        year_range: '1994-2012',
        source: 'Hatla2ee',
        date_read: '2026-12-17',
      },
    },
  ],
  unevidenced_candidates: [
    {
      make: 'Fiat',
      model: '127',
      why: 'searches returned generic tuning content, no Egyptian source that names the model',
    },
    {
      make: 'Honda',
      model: 'Civic (older generations)',
      why: 'search hits were US-market builds; no Egyptian source confirmed',
    },
    {
      make: 'Mitsubishi',
      model: 'Lancer (older generations)',
      why: 'Hatla2ee shows volume (Puma 56, Shark 81 listings) but no named Egyptian modification source yet',
    },
    {
      make: 'Toyota',
      model: 'Corolla AE92',
      why: 'only used-car listings found; no modification source',
    },
    { make: 'Fiat', model: '131', why: 'no Egyptian source found' },
    { make: 'SEAT', model: '133', why: 'search returned unrelated legal-content results' },
    {
      make: 'BMW',
      model: 'E30',
      why: 'only foreign drift content found; no Egyptian source confirmed',
    },
  ],
  general_egyptian_channels_noted: [
    {
      name: 'cars modification تعديلات السيارات (@carsmodification7777)',
      url: 'https://www.youtube.com/@carsmodification7777',
      date_read: '2026-12-17',
      what: '20.2K subscribers, 356 videos, Egyptian; content seen is bumpers and parts for modern cars (Tucson, Sportage, Elantra), so not evidence for the classic tier',
    },
    {
      name: 'Tuning Mania Egypt',
      url: 'https://www.youtube.com/channel/UCKjGT-x6jeOEKtjR0JFzuhA',
      date_read: '2026-12-17',
      what: '28 subscribers, 9 videos - too small to count as scene evidence',
    },
  ],
};

function title(slug) {
  if (MODEL_FIX[slug]) return MODEL_FIX[slug];
  return slug
    .replace(/_/g, '-')
    .split('-')
    .map((p) =>
      p && (p.match(/^\d+$/) || (p.length <= 3 && p === p.toUpperCase()))
        ? p.toUpperCase()
        : p.charAt(0).toUpperCase() + p.slice(1),
    )
    .join(' ');
}

const isBucket = (make, model) => {
  const m = model.trim().toLowerCase();
  const mk = make.trim().toLowerCase();
  return m === mk || m === mk.split('-')[0] || m === mk.replace(/-/g, ' ');
};

const raw = JSON.parse(readFileSync(RAW, 'utf8'));
const dealer = JSON.parse(readFileSync(DEALER, 'utf8'));
const norm = (s) =>
  String(s ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
const dealerIndex = new Map();
for (const r of dealer.rows) {
  const k = norm(r.name);
  if (!dealerIndex.has(k)) dealerIndex.set(k, new Set());
  dealerIndex.get(k).add(norm(r.brand));
}
/** A row is in the dealer catalogue when the nameplate and a compatible make both match. */
function inDealerCatalogue(make, model) {
  const brands = dealerIndex.get(norm(model));
  if (!brands) return false;
  const b = norm(make);
  for (const x of brands) if (x === b || b.startsWith(x) || x.startsWith(b)) return true;
  return false;
}
const salesRank = new Map();
SALES_2025.forEach(([mk, md], i) => {
  if (mk) salesRank.set(`${mk}|${md}`, i + 1);
});

const candidates = [];
const excluded = [];
for (const row of raw.rows) {
  if (row.listings === null || row.listings === undefined) {
    excluded.push({
      brand: row.brand,
      model_slug: row.model,
      listings: null,
      reason: 'no live listing count on the model page',
    });
    continue;
  }
  if (row.model === row.brand || row.model.length <= 1) {
    excluded.push({
      brand: row.brand,
      model_slug: row.model,
      listings: row.listings,
      reason: 'brand-level or single-letter bucket on Hatla2ee, not a single nameplate',
    });
    continue;
  }
  const make = BRAND[row.brand] ?? title(row.brand);
  const model = title(row.model);
  if (isBucket(make, model)) {
    excluded.push({
      brand: row.brand,
      model_slug: row.model,
      listings: row.listings,
      reason: 'model title equals the make name (brand-level bucket on Hatla2ee)',
    });
    continue;
  }
  if (row.year_max !== null && row.year_max < YEAR_MIN) {
    excluded.push({
      make,
      model,
      year_min: row.year_min,
      year_max: row.year_max,
      listings: row.listings,
      reason: `no listing inside the ${YEAR_MIN}-${YEAR_MAX} window`,
    });
    continue;
  }
  candidates.push({
    make,
    model,
    brand_slug: row.brand,
    model_slug: row.model,
    listings: row.listings,
    year_min: row.year_min,
    year_max: row.year_max,
    sales_rank_2025: salesRank.get(`${make.toLowerCase()}|${model.toLowerCase()}`) ?? null,
    dealer_catalogue_wp58: inDealerCatalogue(make, model),
  });
}

const maxListings = Math.max(...candidates.map((c) => c.listings));
for (const c of candidates) {
  c.marketplace_score =
    Math.round(((100 * Math.log1p(c.listings)) / Math.log1p(maxListings)) * 10) / 10;
  c.sales_score = c.sales_rank_2025
    ? Math.round(((100 * (11 - c.sales_rank_2025)) / 10) * 10) / 10
    : null;
  c.dealer_score = c.dealer_catalogue_wp58 ? 100 : 0;
  const have = Object.keys(WEIGHTS).filter((k) => c[k] !== null);
  const total = have.reduce((a, k) => a + WEIGHTS[k], 0);
  c.score = Math.round((have.reduce((a, k) => a + WEIGHTS[k] * c[k], 0) / total) * 10) / 10;
  c.signals_used = have.length;
}
candidates.sort((a, b) => b.score - a.score || b.listings - a.listings);
candidates.forEach((c, i) => {
  c.rank = i + 1;
});

const out = {
  generated_at: raw.read_on,
  generated_by: 'scripts/models/build-egypt-demand.mjs',
  market: 'Egypt',
  year_window: { min: YEAR_MIN, max: YEAR_MAX, preferred_min: 2015 },
  weights: WEIGHTS,
  signals: {
    sales_2025_eg: {
      source: SALES_SOURCE,
      read_on: '2026-12-17',
      coverage: 'top-10 model order published in text; per-model units not published',
    },
    hatla2ee_listings: {
      source: raw.source,
      read_on: raw.read_on,
      coverage: `${raw.rows.length} models read, ${candidates.length} scored`,
    },
    google_trends_eg: null,
    social_reach_eg: null,
    dealer_catalogue_wp58: {
      source: dealer.source,
      read_on: dealer.read_on,
      coverage: `${candidates.filter((c) => c.dealer_catalogue_wp58).length} of ${candidates.length} rows matched by make and model`,
    },
  },
  scope: {
    main_list: `model years ${YEAR_MIN}-${YEAR_MAX}, ranked on listings + dealer catalogue + 2025 sales`,
    enthusiast_tier:
      'pre-2010 youth-modified cars, ranked on documented Egyptian modification scene only',
  },
  count: candidates.length,
  models: candidates,
  excluded,
  enthusiast_tier: ENTHUSIAST_TIER,
};
writeFileSync(OUT, `${JSON.stringify(out, null, 2)}\n`);
console.log(
  `wrote ${OUT}: ${candidates.length} models, ${excluded.length} excluded, ${ENTHUSIAST_TIER.ranked.length} ranked enthusiast + ${ENTHUSIAST_TIER.unevidenced_candidates.length} unevidenced`,
);
