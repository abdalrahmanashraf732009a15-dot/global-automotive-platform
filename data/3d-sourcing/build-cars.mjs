// Builds cars.json: the 500-car backbone (PR #247 catalogue) + the pre-2010 enthusiast tier.
// Each car carries the query set and the name-gate groups the pipeline uses.
import fs from 'node:fs';

const cat = JSON.parse(fs.readFileSync('/home/sandbox/work/3d/catalogue.json', 'utf8'));
const ALIAS = {
  chevrolet: ['chevrolet', 'chevy'],
  volkswagen: ['volkswagen', 'vw'],
  'mercedes-benz': ['mercedes', 'benz'],
  hyundai: ['hyundai'],
  'alfa romeo': ['alfa romeo', 'alfa'],
  'aston martin': ['aston martin', 'aston'],
  'rolls-royce': ['rolls royce', 'rollsroyce', 'rolls-royce'],
  'land rover': ['land rover', 'landrover'],
  citroen: ['citroen', 'citroën'],
  skoda: ['skoda', 'škoda'],
  seat: ['seat'],
  dacia: ['dacia'],
  genesis: ['genesis'],
  gmc: ['gmc'],
  ram: ['ram'],
  mini: ['mini'],
  'maruti suzuki': ['maruti', 'suzuki'],
  'great wall': ['great wall', 'gwm'],
  haval: ['haval'],
  changan: ['changan'],
  geely: ['geely'],
  byd: ['byd'],
  chery: ['chery'],
  mg: ['mg'],
  wuling: ['wuling'],
  polestar: ['polestar'],
  cupra: ['cupra'],
  lada: ['lada', 'vaz'],
};

const GENERIC = new Set(['series', 'class', 'model', 'grand', 'super', 'new', 'the']);

function slug(s) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function groupsFor(car) {
  const parts = car.toLowerCase().split(/\s+/);
  const make =
    parts[0] === 'mercedes-benz'
      ? 'mercedes-benz'
      : parts[0] === 'alfa'
        ? 'alfa romeo'
        : parts[0] === 'aston'
          ? 'aston martin'
          : parts[0] === 'rolls-royce'
            ? 'rolls-royce'
            : parts[0] === 'maruti'
              ? 'maruti suzuki'
              : parts[0];
  const modelTokens = car
    .toLowerCase()
    .replace(new RegExp('^' + make.replace(/[-]/g, '\\-') + '\\s*'), '')
    .split(/\s+/)
    .filter(Boolean);
  const groups = [];
  const makeAlt = ALIAS[make] || [make];
  groups.push(makeAlt);
  for (const t of modelTokens) {
    const clean = t.replace(/[^a-z0-9.]/g, '');
    if (!clean) continue;
    if (GENERIC.has(clean) && modelTokens.length > 1) {
      groups.push([clean]);
      continue;
    }
    groups.push([clean]);
  }
  return { make, groups };
}

const out = [];
let rank = 0;
for (const row of cat.catalogue) {
  rank++;
  const car = row.car;
  const { make, groups } = groupsFor(car);
  out.push({
    id: slug(car),
    kind: 'car',
    tier: 'main',
    rank,
    car,
    make,
    model: car.slice(make.length).trim() || car,
    must: groups,
    queries: [car, `${car} 2014`, `${car} 2022`],
    priority: rank,
  });
}
for (const row of cat.no_candidate || []) {
  const car = typeof row === 'string' ? row : row.car;
  if (!car) continue;
  rank++;
  const { make, groups } = groupsFor(car);
  out.push({
    id: slug(car),
    kind: 'car',
    tier: 'main',
    rank,
    car,
    make,
    model: car.slice(make.length).trim() || car,
    must: groups,
    queries: [car, `${car} 2014`, `${car} 2022`],
    priority: rank,
  });
}

// Pre-2010 enthusiast tier: the cars young Egyptians actually modify. Ordered by how strong that scene is.
const ENTHUSIAST = [
  'Fiat 128',
  'Lada 2107',
  'Fiat 127',
  'Volkswagen Golf Mk2',
  'Honda Civic EK',
  'Honda Civic EG',
  'Mitsubishi Lancer Evolution',
  'Toyota Corolla AE92',
  'Toyota Corolla AE101',
  'Fiat 131',
  'Opel Kadett E',
  'Opel Astra F',
  'BMW E30',
  'BMW E36',
  'Mercedes-Benz 190E',
  'Nissan Sunny B13',
  'Nissan Sunny B14',
  'Renault 12',
  'Peugeot 504',
  'Ford Escort Mk5',
  'Fiat Tempra',
  'Fiat Punto Mk1',
  'Daewoo Lanos',
  'Hyundai Accent X3',
  'Kia Pride',
  'Proton Wira',
  'Skoda Felicia',
  'Seat Ibiza Mk2',
  'Suzuki Swift Mk2',
  'Mitsubishi Colt',
  'Honda Civic EF',
  'Toyota Corolla AE111',
  'Volkswagen Golf Mk1',
  'Renault 9',
  'Mercedes-Benz W123',
];
ENTHUSIAST.forEach((car, i) => {
  const { make, groups } = groupsFor(car);
  out.push({
    id: slug(car),
    kind: 'car',
    tier: 'enthusiast',
    rank: 1000 + i,
    car,
    make,
    model: car.slice(make.length).trim() || car,
    must: groups,
    queries: [car, car.replace(/\s+(Mk\d|EK|EG|EF|AE\d+|B1\d|X3|W123)$/i, ''), car],
    priority: 5000 + i, // after the main list
  });
});

fs.writeFileSync('/home/sandbox/work/3d/cars.json', JSON.stringify(out, null, 1));
const ids = new Set(out.map((c) => c.id));
console.log(
  JSON.stringify({
    cars: out.length,
    uniqueIds: ids.size,
    main: out.filter((c) => c.tier === 'main').length,
    enthusiast: out.filter((c) => c.tier === 'enthusiast').length,
  }),
);
