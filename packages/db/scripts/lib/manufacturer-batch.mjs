/* Convert a documented manufacturer batch into catalogue rows.
 *
 * The batch file (data/models/manufacturer-batch-2026-12-31.json) records what
 * a manufacturer document states and nothing else: make, model, sometimes a
 * trim, the model year written inside the document, a power figure in the
 * unit the maker printed, an engine identity, and the document's URL. That is
 * exactly the catalogue gate (cars-pass.json `gate`): year inside an official
 * manufacturer document + manufacturer source + power figure + engine
 * identity. Everything the document does not state stays missing here too —
 * no body, segment, transmission, drivetrain, price, seats, doors, weight,
 * dimensions, generation, market or image is derived, guessed or borrowed
 * from another trim, market or model year. A trim name that hints at a
 * drivetrain ("xDrive") is a name, not a drivetrain fact.
 *
 * Power keeps the unit the maker printed, following the rows already in the
 * catalogue: hp stated is stored as power_hp; PS stated is stored as
 * power_hp with the PS figure in power_note (the Audi rows do this); kW only
 * is stored as power_kw + power_unit 'kW' with power_hp null and the
 * converted figure only in power_hp_display (the Exeed/Kia rows do this).
 *
 * Market is 'missing', declared rather than invented: production_years
 * requires a market row, the batch states none, and the documents come from
 * several regions. 'missing' says so in the data, the same honesty
 * generation_status 'missing' gives a row with no sourced generation. Which
 * market these records belong to is a reviewer decision; until then no
 * market is claimed for them.
 *
 * Image is null: there is no picture and no licence record for these rows,
 * and vehicle_images.media_asset_id is NOT NULL, so an image record without
 * a real file cannot exist without fabricating a file, a checksum and a
 * licence. The importer reports the row as an image placeholder and imports
 * the car; attaching a picture is a separate, authorised step.
 *
 * Pure: no database, no filesystem, no clock. The orchestrator
 * (../import-manufacturer-batch.mjs) seeds the model keys and runs the
 * catalogue importer over the rows this module returns.
 */
import { slug } from './engine-identity.mjs';
import { evidenceUrlsArePublic, isPublicHttpsSourceUrl } from './source-url.mjs';
import {
  foldBrandAlias,
  gluedBrandRest,
  knownBrandKey,
  stripBrandPrefixTokens,
  stripModelIdentityTokens,
} from './pending-models.mjs';

/* The fields a ready row must carry, all of them: the gate, restated as a
   refusal so a half-documented row can never ride in with the ready ones. */
const READY_FIELDS = ['make', 'model', 'year', 'power', 'engine', 'source_url'];

/* Standard catalogue fields this batch never states. They are null on every
   converted row and named in its `missing` list, so a reader of the row sees
   the gaps without diffing it against a complete record. */
const ALWAYS_MISSING = [
  'body',
  'segment',
  'transmission',
  'drivetrain',
  'acceleration_0_100_s',
  'top_speed_kmh',
  'weight_kg',
  'seats',
  'doors',
  'price',
  'dimensions_mm',
  'fuel_consumption_l_100km',
  'generation',
  'market',
  'image',
];

/* "horsepower" is hp spelled out (batch B's Kia Rio: "130 horsepower"); it is
   the same printed unit, not a conversion. */
const POWER = /(?<![\d.,eE])(\d+(?:[.,]\d+)?)\s*(horsepower|hp|ps|kw)\b/i;
const CC = /(?<![\d.,])(\d{1,3}(?:,\d{3})+|\d{3,5})(?![\d.,])\s*cc\b/i;
/* "1.6-liter" states the same litres as "1.6L"; a bare "1.6" with no unit
   (batch B's Hyundai Accent "1.6 MPi") states no displacement unit and
   stays null. */
const LITRES = /(?<![\d.,])(\d+(?:[.,]\d+)?)[-\s]?(?:liters?|litres?|L)\b/i;
const CYLINDERS = [
  /(?<![\d.,])(\d+)[-\s]cylinder/i,
  /inline[-\s]?(\d+)\b/i,
  /\bV-?(\d+)\b/,
  /\bI-?(\d+)\b/,
];
/* A cylinder count spelled out ("four-cylinder", batch B's Kia Rio) is the
   same stated figure as "4-cylinder". */
const CYLINDER_WORDS = { three: 3, four: 4, five: 5, six: 6, eight: 8, twelve: 12 };

/* Factory engine codes the batch states as codes, by make|model. Anything
   else in the engine string is a description, and a description stored as a
   code would read downstream as a factory fact nobody published (0051). */
const STATED_ENGINE_CODES = Object.freeze({
  'Chevrolet|Optra': 'LAR',
  'BMW|X3': 'B48B20O2',
});

function parsePower(text, id) {
  /* One positive printed figure only: a sign, a range, a thousands comma
     or zero must refuse rather than silently become another power. A
     secondary net figure after a slash stays in power_note as printed. */
  if (
    /(?:^|[^\d])[-+\u2212\u2013\u2014]\s*\d+(?:[.,]\d+)?\s*(?:horsepower|hp|ps|kw)\b/i.test(text) ||
    /\d+(?:[.,]\d+)?\s*\/\s*\d+(?:[.,]\d+)?\s*(?:horsepower|hp|ps|kw)\b/i.test(text) ||
    /\d+(?:[.,]\d+)?\s*[-\u2013]\s*\d+(?:[.,]\d+)?\s*(?:horsepower|hp|ps|kw)\b/i.test(text) ||
    /\d,\d{3}\s*(?:horsepower|hp|ps|kw)\b/i.test(text)
  ) {
    throw new Error(`manufacturer batch: record ${id} power is not one positive figure: "${text}"`);
  }
  /* A qualified figure is not the figure: "up to 200 hp", ">200 hp approx",
     "150 to 200 hp" and "not 200 hp" state a bound or a denial, and storing
     200 would invent the exact power the document declined to state. */
  if (
    /\b(?:up to|over|under|approx\w*|about|around|circa|estimated?|nearly|more than|less than|at least|at most|between|not|no|without|anti(?!-lock\b))\b[^.]*\d+(?:[.,]\d+)?\s*(?:horsepower|hp|ps|kw)\b/i.test(
      text,
    ) ||
    /(?:^|[^\d])~\s*\d+(?:[.,]\d+)?\s*(?:horsepower|hp|ps|kw)\b/i.test(text) ||
    /\d+(?:[.,]\d+)?\s*(?:horsepower|hp|ps|kw)\b\s*(?:approx\w*|around|circa|estimated?|minimum|maximum|or so|or more|or less|at least|at most)\b/i.test(
      text,
    ) ||
    /[<>≤≥≈~]\s*\d+(?:[.,]\d+)?\s*(?:horsepower|hp|ps|kw)\b/i.test(text) ||
    /\d+(?:[.,]\d+)?\s*(?:horsepower|hp|ps|kw)?\s+(?:to|or)\s+\d+(?:[.,]\d+)?\s*(?:horsepower|hp|ps|kw)\b/i.test(
      text,
    )
  ) {
    throw new Error(`manufacturer batch: record ${id} power is qualified, not stated: "${text}"`);
  }
  const match = POWER.exec(text);
  if (!match) {
    throw new Error(`manufacturer batch: record ${id} states no readable power figure: "${text}"`);
  }
  const value = Number(match[1].replace(',', '.'));
  /* A second printed figure may only restate the first in the other unit
     ("163PS (120kW)") or be its marked net figure ("73 kW / 70 kW net").
     "200 hp, 100 kW" contradicts itself; the first figure must not win. */
  const toKw = (v, unit) => (unit === 'kw' ? v : unit === 'ps' ? v * 0.73549875 : v * 0.74569987);
  const figures = [...text.matchAll(new RegExp(POWER.source, 'gi'))].map((m) => ({
    value: Number(m[1].replace(',', '.')),
    unit: m[2].toLowerCase() === 'horsepower' ? 'hp' : m[2].toLowerCase(),
    rest: text.slice(m.index + m[0].length, m.index + m[0].length + 12),
  }));
  for (const other of figures.slice(1)) {
    const equivalent =
      Math.abs(toKw(other.value, other.unit) - toKw(value, figures[0].unit)) <=
      Math.max(1.5, toKw(value, figures[0].unit) * 0.02);
    if (
      /^\s*net\b/i.test(other.rest) &&
      toKw(other.value, other.unit) > toKw(value, figures[0].unit) * 1.02
    ) {
      throw new Error(`manufacturer batch: record ${id} net power exceeds gross power: "${text}"`);
    }
    if (!equivalent && !/^\s*net\b/i.test(other.rest)) {
      throw new Error(
        `manufacturer batch: record ${id} power states contradictory figures: "${text}"`,
      );
    }
  }
  if (!(value > 0)) {
    throw new Error(`manufacturer batch: record ${id} power is not positive: "${text}"`);
  }
  const printed = match[2].toLowerCase();
  const unit = printed === 'horsepower' ? 'hp' : printed;
  if (unit === 'kw') {
    return {
      power_hp: null,
      power_kw: value,
      power_unit: 'kW',
      /* Display only, never stored as the figure: 1 kW = 1.34102 hp. */
      power_hp_display: Math.round(value * 1.34102),
    };
  }
  /* hp as printed, or PS as printed under the catalogue's existing
     convention; power_note keeps the printed unit either way. */
  return { power_hp: value, power_kw: null, power_unit: null, power_hp_display: null };
}

function parseEngine(record) {
  const text = record.engine;
  /* A signed or negated figure is not the positive fact it contains:
     "-1600 cc, -4-cylinder, non-hybrid petrol" must not become
     1600 cc / 4 cylinders / hybrid. Signed/zero figures stay unstated. */
  const signed = (unit) => new RegExp(`[-+\\u2212]\\s*\\d[\\d.,]*\\s*(?:${unit})`, 'i').test(text);
  /* Alternatives state no single fact: "1.6L or 2.0L" must not become 1.6.
     Distinct stated values for one field stay unstated. */
  const distinct = (pattern, parse) => {
    const values = [...text.matchAll(new RegExp(pattern.source, 'gi'))]
      .map(parse)
      .filter((v) => v > 0);
    return new Set(values).size === 1 ? values[0] : null;
  };
  /* Alternatives across units state no single size either. */
  const displacementAlternative =
    /\d[\d.,]*\s*(?:cc|liters?|litres?|L)\b[^.]*\bor\b[^.]*\d[\d.,]*\s*(?:cc|liters?|litres?|L)\b/i.test(
      text,
    );
  const ccValue = displacementAlternative
    ? null
    : distinct(CC, (m) => Number(m[1].replaceAll(',', '')));
  const litresValue = displacementAlternative
    ? null
    : distinct(LITRES, (m) => Number(m[1].replace(',', '.')));
  const cc = ccValue != null ? [null, String(ccValue)] : null;
  const litres = litresValue != null ? [null, String(litresValue)] : null;
  let cylinders = null;
  /* "four or six cylinder" states alternatives, not six: the word pattern
     below would otherwise keep only the second figure. */
  const cylinderAlternative =
    /\b(?:three|four|five|six|eight|twelve|\d+)\s+or\s+(?:three|four|five|six|eight|twelve|\d+)(?:[-\s]cylinder|\s*cylinders?)?\b/i.test(
      text,
    ) ||
    /\b(?:three|four|five|six|eight|twelve|\d+)[-\s]cylinder\b[^.]*\bor\b[^.]*\b(?:three|four|five|six|eight|twelve|\d+)[-\s]cylinder\b/i.test(
      text,
    );
  if (!cylinderAlternative && !signed('-?cylinder|inline-|V\\d')) {
    const stated = new Set();
    for (const pattern of CYLINDERS) {
      for (const match of text.matchAll(new RegExp(pattern.source, 'gi')))
        stated.add(Number(match[1]));
    }
    for (const match of text.matchAll(
      /\b(?:inline[-\s])?(three|four|five|six|eight|twelve)[-\s]cylinder\b/gi,
    ))
      stated.add(CYLINDER_WORDS[match[1].toLowerCase()]);
    if (stated.size === 1) cylinders = [...stated][0];
  }
  const parsedCc = cc && !signed('cc') ? Number(cc[1].replaceAll(',', '')) : null;
  const displacementCc = parsedCc > 0 ? parsedCc : null;
  const printedLitres =
    litres && !signed('liters?|litres?|L') ? Number(litres[1].replace(',', '.')) : null;
  /* «2.0L, 1600 cc» contradicts itself; nominal litres tolerate the real
     capacity's rounding (1998 cc is 2.0L), not a different engine size. */
  if (
    displacementCc != null &&
    printedLitres > 0 &&
    Math.abs(displacementCc - printedLitres * 1000) > Math.max(100, displacementCc * 0.06)
  ) {
    throw new Error(`manufacturer batch: engine litres and cc contradict each other: "${text}"`);
  }
  /* Fuel/hybrid from stated words only, negations stripped first.
     A pure EV ("electric motor", no combustion fuel) is electric and NOT
     hybrid; hybrid needs the word hybrid or an electric motor beside a
     stated combustion fuel. "Electric" naming a component (auxiliary
     compressor, pump...) states no fuel. "Gas" alone is petrol; natural
     gas is not. */
  const fuelCleaned = text
    .replace(
      /\b(?:non|not|anti|no|without)[-\s]?(?:petrol|gasoline|diesel|electric(?:[-\s]?(?:motor))?|e-motor|hydrogen|hybrid)\b/gi,
      '',
    )
    .replace(/\b(?:petrol|gasoline|diesel|electric|hydrogen|hybrid)-free\b/gi, '')
    .replace(
      /\belectric\s+(?:auxiliary\s+)?(?:compressor|turbo(?:charger)?|supercharger|pump|fan|heater|steering|brake|water pump|oil pump)\b/gi,
      '',
    );
  const combustionFuels = [
    /\bdiesel\b/i.test(fuelCleaned) ? 'diesel' : null,
    /\bhydrogen\b/i.test(fuelCleaned) ? 'hydrogen' : null,
    /petrol|gasoline|(?<!natural\s)\bgas\b/i.test(fuelCleaned) ? 'petrol' : null,
  ].filter(Boolean);
  const electricStated = /\belectric\b|\be-motor\b/i.test(fuelCleaned);
  /* "hybrid or petrol" is two alternatives, not a hybrid petrol fact. */
  const fuelAlternative =
    /\b(?:hybrid|petrol|gasoline|diesel|electric|hydrogen)\s+or\s+(?:hybrid|petrol|gasoline|diesel|electric|hydrogen)\b/i.test(
      fuelCleaned,
    );
  const hybridStated =
    !fuelAlternative &&
    (/\bhybrid\b/i.test(fuelCleaned) ||
      (/electric motor|e-motor/i.test(fuelCleaned) && combustionFuels.length > 0));
  const fuelType = fuelAlternative
    ? null
    : combustionFuels.length === 1
      ? combustionFuels[0]
      : combustionFuels.length === 0 && electricStated
        ? 'electric'
        : null;
  return {
    /* The engine identity exactly as the batch records the document stating
       it. Shortening it would be an editorial act on a sourced string. */
    name: text,
    code: (() => {
      const stated = STATED_ENGINE_CODES[`${record.make}|${record.model}`];
      return stated && new RegExp(`\\b${stated}\\b`, 'i').test(text) ? stated : null;
    })(),
    displacement_cc: displacementCc,
    /* Litres only when printed, or exact arithmetic on a printed cc figure.
       A printed "3.6L" never becomes 3600 cc: the real capacity is not a
       round number and the document did not state it. */
    displacement_l:
      litres && !signed('liters?|litres?|L') && Number(litres[1].replace(',', '.')) > 0
        ? Number(litres[1].replace(',', '.'))
        : displacementCc != null
          ? displacementCc / 1000
          : null,
    cylinders: cylinders > 0 ? cylinders : null,
    layout: null,
    /* Stated fuel only, negations stripped first: "non-hybrid petrol" is
       petrol, "petrol-free electric" is electric, a bare "Diesel" is diesel
       (it used to fall to null and be reported missing though stated). */
    fuel_type: fuelType,
    /* The engine text states hybrid; a trim merely named Hybrid is a name,
       not a drivetrain fact (the same rule as xDrive in the header). */
    hybrid: hybridStated ? true : null,
  };
}

function convertRecord(record, batch) {
  for (const field of READY_FIELDS) {
    if (
      record[field] == null ||
      (typeof record[field] === 'string' && !record[field].trim()) ||
      (field !== 'year' && typeof record[field] !== 'string')
    ) {
      throw new Error(
        `manufacturer batch: ready record ${record.make ?? '?'} ${record.model ?? '?'} ` +
          `states no ${field}; the gate refuses it`,
      );
    }
  }
  if (!Number.isInteger(record.year) || record.year < 1900 || record.year > 2100) {
    throw new Error(
      `manufacturer batch: ready record ${record.make} ${record.model} year is not a model year: ${record.year}`,
    );
  }
  if (!isPublicHttpsSourceUrl(record.source_url) || !evidenceUrlsArePublic(record.evidence)) {
    throw new Error(
      `manufacturer batch: ready record ${record.make} ${record.model} source is not an https manufacturer document: ${record.source_url}`,
    );
  }

  /* A placeholder is not an identity: engine «unknown» converted to an
     eligible row whose engine name was literally unknown. The trim
     placeholder folds to missing; make/model/engine placeholders refuse. */
  for (const field of ['make', 'model', 'engine']) {
    const folded = record[field]
      .trim()
      .toLowerCase()
      .replace(/[^a-z]+/g, '');
    const tokens = record[field]
      .trim()
      .toLowerCase()
      .split(/[^a-z]+/)
      .filter(Boolean);
    if (
      !folded ||
      [
        'unknown',
        'missing',
        'na',
        'none',
        'tbd',
        'tba',
        'unassigned',
        'test',
        'pending',
        'engine',
        'model',
        'make',
      ].includes(folded) ||
      tokens.some((token) =>
        ['unknown', 'missing', 'tbd', 'tba', 'unassigned', 'test', 'pending', 'none'].includes(
          token,
        ),
      )
    ) {
      throw new Error(
        `manufacturer batch: ready record ${record.make} ${record.model} states placeholder ${field} ` +
          `«${record[field]}»; the gate refuses it`,
      );
    }
  }
  record = {
    ...record,
    make: record.make.trim(),
    model: record.model.trim(),
    source_url: record.source_url.trim(),
  };
  if (!slug(record.make) || !slug(record.model)) {
    throw new Error(
      `manufacturer batch: ready record ${record.make} ${record.model} has no slug identity`,
    );
  }
  if (record.trim != null && typeof record.trim !== 'string') {
    throw new Error(
      `manufacturer batch: ready record ${record.make} ${record.model} trim is not text`,
    );
  }
  const trim =
    typeof record.trim === 'string' &&
    record.trim.trim() &&
    !['missing', 'unknown', 'tbd', 'pending', 'n/a', 'na', 'none', '---'].includes(
      record.trim.trim().toLowerCase(),
    ) &&
    !record.trim
      .trim()
      .toLowerCase()
      .split(/[^a-z]+/)
      .some((token) => ['missing', 'unknown', 'tbd', 'pending', 'none'].includes(token)) &&
    /[\p{L}\p{N}]/u.test(record.trim)
      ? record.trim.trim()
      : null;
  const id = slug([record.make, record.model, trim, record.year].filter(Boolean).join('-'));
  const power = parsePower(record.power, id);
  const engine = parseEngine(record);

  const missing = [...ALWAYS_MISSING];
  if (!trim) missing.push('trim');
  if (engine.displacement_cc == null) missing.push('engine.displacement_cc');
  if (engine.cylinders == null) missing.push('engine.cylinders');
  if (engine.fuel_type == null) missing.push('fuel_type');
  missing.push('torque_nm');

  const powerField = power.power_kw != null ? 'power_kw' : 'power_hp';
  const row = {
    id,
    make: record.make,
    model: record.model,
    trim,
    year: record.year,
    body: null,
    /* Declared missing, not a market claim. See the header. */
    market: 'missing',
    market_note:
      'The manufacturer document states no market for this record; market is missing ' +
      'until a reviewer assigns one. No market is claimed.',
    engine,
    ...power,
    power_note: record.power,
    torque_nm: null,
    torque_note: null,
    transmission: null,
    drivetrain: null,
    acceleration_0_100_s: null,
    top_speed_kmh: null,
    weight_kg: null,
    seats: null,
    doors: null,
    fuel_type: engine.fuel_type,
    price: null,
    price_currency: null,
    price_type: null,
    dimensions_mm: null,
    fuel_consumption_l_100km: null,
    segment: null,
    /* No picture, no licence record, no fabricated file. See the header. */
    image: null,
    sources: {
      year: record.source_url,
      [powerField]: record.source_url,
      'engine.name': record.source_url,
    },
    evidence: {
      ...(record.evidence ? { year: record.evidence } : {}),
      [powerField]: record.power,
      'engine.name': record.engine,
    },
    notes:
      `Manufacturer batch ${batch.batch ?? 'unnamed'} (read ${batch.reading_date ?? 'undated'}), ` +
      /* Source-list rank, not always Egypt-demand: batch G's dealer-catalogue
         rows carry their row number in that file, and the batch file's
         name_unification states which list each rank belongs to. */
      `source-list rank ${record.rank ?? 'unranked'}. Only the manufacturer source, model year, ` +
      'power figure and engine identity are stated; every other field is missing, not estimated.',
    missing,
    catalogue_eligible: true,
  };
  if (!evidenceUrlsArePublic(JSON.stringify(row))) {
    throw new Error(
      `manufacturer batch: ready record ${record.make} ${record.model} carries a non-public URL in its converted fields; the gate refuses it`,
    );
  }
  return row;
}

/**
 * The batch's ready records as catalogue rows, in the shape
 * import-cars-pass.mjs reads. Only `ready` converts: partial, pending and
 * undocumented records are counted in the returned summary and left in the
 * batch file, where their missing fields are already named.
 *
 * @param {object} batch parsed manufacturer-batch JSON
 * @returns {{ file: object, summary: object }}
 */
export function convertManufacturerBatch(batch) {
  if (!batch || !Array.isArray(batch.ready)) {
    throw new Error('manufacturer batch: no ready array; nothing to convert');
  }
  const knownArrays = new Set([
    'ready',
    'partial',
    'pending_year_evidence',
    'no_manufacturer_document_found',
    'configurations_not_counted',
    'name_unification',
  ]);
  const knownMeta = new Set(['batch', 'gate', 'status', 'reading_date', 'name_unification_note']);
  for (const [key, value] of Object.entries(batch)) {
    if (
      value != null &&
      typeof value === 'object' &&
      !knownArrays.has(key) &&
      !knownMeta.has(key)
    ) {
      /* held_records: {records:[...]} hid a held twin from the gate exactly
         like an unknown array did; any unknown container refuses. */
      throw new Error(`manufacturer batch: unknown record container ${key}; refusing to hide it`);
    }
    if (knownArrays.has(key) && key !== 'ready' && value != null && !Array.isArray(value)) {
      throw new Error(`manufacturer batch: ${key} must be an array when present`);
    }
  }
  /* A record held in any other array must not ride in through `ready`:
     the same identity in ready and pending/partial/undocumented means the
     batch itself has not decided the record is documented. */
  /* Held identity folds spelling punctuation: "500 X" held must block
     "500X" ready and "CRV" must block "CR-V". A non-Latin make slugifies
     empty, so fall back to its folded letters instead of matching any make. */
  const foldDigits = (value) =>
    String(value ?? '')
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));
  const partOf = (value) => {
    const folded = slug(foldDigits(value).trim()).replaceAll('-', '');
    return (
      folded ||
      String(value ?? '')
        .normalize('NFKD')
        .replace(/\p{M}/gu, '')
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, '')
    );
  };
  /* A held record often lacks the very fact that is unproven — its year
     (pending_year_evidence) or trim. Those missing parts are wildcards:
     Fiat Tipo Hybrid held with year "missing" must still block a ready
     Fiat Tipo Hybrid 2022, or the held record rides in through ready. */
  const CORPORATE = new Set([
    'motor',
    'motors',
    'automobile',
    'automobiles',
    'automotive',
    'auto',
    'cars',
    'vehicles',
    'mobility',
    'company',
    'co',
    'corporation',
    'corp',
    'limited',
    'ltd',
    'llc',
    'inc',
    'group',
    'holdings',
    'gmbh',
    'trucks',
    'sa',
    'ag',
    'bv',
  ]);
  const tokensOfValue = (value) => slug(foldDigits(value).trim()).split('-').filter(Boolean);
  /* «Toyota Motor Corporation» held must block «Toyota» ready, and a model
     stated as the full «Toyota Motor Corolla» is Corolla under Toyota. */
  const makePartOf = (value) => {
    const tokens = tokensOfValue(value).filter((token) => !CORPORATE.has(token));
    /* «Chevy» is Chevrolet: a held Chevrolet record blocks its Chevy
       spelling, and the two spellings are not two ready identities. */
    return knownBrandKey(value) || foldBrandAlias(tokens.join('')) || partOf(value);
  };
  const modelTokensOf = (record) =>
    /* Every make spelling strips: a held Chevrolet record blocks a
       ready «Chevy Optra», and the two spellings are one identity.
       Body/year/generation/trim folded into the model field strip too:
       held «Corolla» must block ready «Corolla Sedan» / «Corolla 2024»
       / «LS Corolla» even with no trim stated on either side. */
    stripModelIdentityTokens(
      stripBrandPrefixTokens(tokensOfValue(record.model), record.make, tokensOfValue),
    );
  const modelPartOf = (record) => {
    const joined = modelTokensOf(record).join('');
    return gluedBrandRest(joined, record.make) || joined || partOf(record.model);
  };
  /* Prefix comparison must see the glued-stripped model too: held
     Chevrolet Cruze/LS blocks ready ChevroletCruze/LS Life. */
  const effectiveModelTokensOf = (record) => {
    const tokens = modelTokensOf(record);
    const glued = gluedBrandRest(tokens.join(''), record.make);
    return glued ? [glued] : tokens;
  };
  const missingPart = (value) => {
    const part = partOf(value);
    return part === '' || part === 'missing' || part === 'unknown';
  };
  const held = [];
  for (const key of knownArrays) {
    if (key === 'ready' || key === 'name_unification' || !Array.isArray(batch[key])) continue;
    for (const record of batch[key]) {
      if (key === 'configurations_not_counted' && typeof record === 'string') continue;
      if (
        !record ||
        typeof record !== 'object' ||
        Array.isArray(record) ||
        typeof record.make !== 'string' ||
        !record.make.trim() ||
        typeof record.model !== 'string' ||
        !record.model.trim() ||
        (record.trim != null && typeof record.trim !== 'string') ||
        (record.year != null && typeof record.year !== 'string' && typeof record.year !== 'number')
      ) {
        throw new Error(
          `manufacturer batch: held record in ${key} must be an object naming make and model`,
        );
      }
      held.push({ record, key });
    }
  }
  /* A record-like object nested in metadata (gate.records, a
     name_unification object) is a held record wherever it hides. */
  const collectNested = (value, key) => {
    if (!value || typeof value !== 'object') return;
    if (
      !Array.isArray(value) &&
      typeof value.make === 'string' &&
      value.make.trim() &&
      typeof value.model === 'string' &&
      value.model.trim()
    ) {
      held.push({ record: value, key });
      return;
    }
    for (const child of Array.isArray(value) ? value : Object.values(value))
      collectNested(child, key);
  };
  for (const [key, value] of Object.entries(batch)) {
    if (key === 'ready' || knownArrays.has(key)) continue;
    collectNested(value, key);
  }
  if (Array.isArray(batch.name_unification))
    collectNested(batch.name_unification, 'name_unification');
  const tokensOf = (value) => slug(foldDigits(value).trim()).split('-').filter(Boolean);
  const heldKeyFor = (record) => {
    for (const { record: heldRecord, key } of held) {
      if (makePartOf(heldRecord.make) !== makePartOf(record.make)) continue;
      if (!missingPart(heldRecord.year) && partOf(heldRecord.year) !== partOf(record.year)) {
        /* A held year range («2022-2023») holds every year inside it. */
        const years =
          String(heldRecord.year)
            .match(/(?<!\d)(?:19|20)\d{2}(?!\d)/g)
            ?.map(Number) ?? [];
        const readyYear = Number(record.year);
        const inRange =
          years.includes(readyYear) ||
          (years.length >= 2 && readyYear >= Math.min(...years) && readyYear <= Math.max(...years));
        if (!inRange) continue;
      }
      /* Model/trim split is spelling, not identity: held "Tipo Hybrid"
         (no trim) blocks ready Tipo + Hybrid, and held Tipo + Hybrid
         blocks a ready Tipo whose trim is unstated (it may be that trim). */
      const heldModel = modelPartOf(heldRecord);
      const readyModel = modelPartOf(record);
      const heldTrim = missingPart(heldRecord.trim) ? '' : partOf(heldRecord.trim);
      const readyTrim = missingPart(record.trim) ? '' : partOf(record.trim);
      const heldTokens = [
        ...effectiveModelTokensOf(heldRecord),
        ...(missingPart(heldRecord.trim) ? [] : tokensOf(heldRecord.trim)),
      ];
      const readyTokens = [
        ...effectiveModelTokensOf(record),
        ...(missingPart(record.trim) ? [] : tokensOf(record.trim)),
      ];
      const prefix = (a, b) => a.length <= b.length && a.every((token, i) => token === b[i]);
      /* Model/trim split is spelling: held Tipo + Hybrid also blocks ready
         Tipo Hybrid + Life, and a held configuration blocks its ready
         extension. Prefix overlap is held, never silently converted. */
      const sameIdentity =
        heldModel + heldTrim === readyModel + readyTrim ||
        /* Prefix overlap only where a trim is stated on some side: held
           Accent RB (a different generation, no trim) must not block the
           documented Accent, while held Tipo + Hybrid blocks Tipo Hybrid
           + Life. */
        ((prefix(heldTokens, readyTokens) || prefix(readyTokens, heldTokens)) &&
          Boolean(heldTrim || readyTrim));
      if (!sameIdentity) continue;
      return key;
    }
    return null;
  };
  const heldStates = ['held', 'pending', 'partial', 'undocumented', 'rejected', 'not_ready'];
  const statesFalse = (value) =>
    value === false || (typeof value === 'string' && value.trim().toLowerCase() === 'false');
  if (
    typeof batch.status === 'string' &&
    heldStates.includes(
      batch.status
        .trim()
        .toLowerCase()
        .replace(/[\s-]+/g, '_'),
    )
  ) {
    throw new Error(
      `manufacturer batch: batch status ${batch.status} cannot convert ready records`,
    );
  }
  if (batch.gate && typeof batch.gate === 'object' && statesFalse(batch.gate.documented)) {
    throw new Error('manufacturer batch: gate states documented:false; refusing to convert');
  }
  for (const record of batch.ready) {
    if (!record || typeof record !== 'object' || Array.isArray(record)) {
      throw new Error('manufacturer batch: every ready record must be an object');
    }
    /* Allowlist, not denylist: a ready record carrying held:true,
       eligible:false or an aliases identity the converter ignores would
       convert as eligible around its own stated hold. Real ready records
       carry exactly the nine documented fields; the three known state
       fields are checked below, anything else refuses. */
    const READY_FIELDS = new Set([
      'make',
      'model',
      'trim',
      'year',
      'power',
      'engine',
      'source_url',
      'evidence',
      'rank',
      'status',
      'catalogue_eligible',
      'documented',
    ]);
    const unknownField = Object.keys(record).find((field) => !READY_FIELDS.has(field));
    if (unknownField) {
      throw new Error(
        `manufacturer batch: ready record ${record.make} ${record.model} carries unknown field ${unknownField}; refusing to convert around it`,
      );
    }
    if (
      (typeof record.status === 'string' &&
        heldStates.includes(
          record.status
            .trim()
            .toLowerCase()
            .replace(/[\s-]+/g, '_'),
        )) ||
      statesFalse(record.catalogue_eligible) ||
      statesFalse(record.documented)
    ) {
      throw new Error(
        `manufacturer batch: ready record ${record.make} ${record.model} carries a contradictory held state`,
      );
    }
    const nestedBefore = held.length;
    for (const value of Object.values(record)) {
      if (value && typeof value === 'object') collectNested(value, 'ready');
    }
    if (held.length > nestedBefore) {
      throw new Error(
        `manufacturer batch: ready record ${record.make} ${record.model} hides a nested held record`,
      );
    }
    const heldIn = heldKeyFor(record);
    if (heldIn) {
      throw new Error(
        `manufacturer batch: ready record ${record.make} ${record.model} ${record.year} ` +
          `also appears in ${heldIn}; a held record cannot convert`,
      );
    }
  }
  const cars = batch.ready.map((record) => convertRecord(record, batch));
  const foldedIdentities = new Set();
  for (const record of batch.ready) {
    const identity = `${makePartOf(record.make)}/${modelPartOf(record)}${partOf(record.trim)}/${record.year}`;
    if (foldedIdentities.has(identity)) {
      throw new Error(
        `manufacturer batch: two ready records are one folded identity ${record.make} ${record.model} ${record.year}`,
      );
    }
    foldedIdentities.add(identity);
  }
  const ids = new Set();
  for (const car of cars) {
    if (ids.has(car.id)) {
      throw new Error(`manufacturer batch: two ready records convert to the same id ${car.id}`);
    }
    ids.add(car.id);
  }
  return {
    file: {
      gate: batch.gate ?? null,
      generated_from: `manufacturer batch ${batch.batch ?? 'unnamed'}, read ${batch.reading_date ?? 'undated'}`,
      count: cars.length,
      complete_count: 0,
      catalogue_count: cars.length,
      draft_count: 0,
      cars,
    },
    summary: {
      ready: cars.length,
      not_converted: {
        partial: batch.partial?.length ?? 0,
        pending_year_evidence: batch.pending_year_evidence?.length ?? 0,
        no_manufacturer_document_found: batch.no_manufacturer_document_found?.length ?? 0,
        configurations_not_counted: batch.configurations_not_counted?.length ?? 0,
      },
      ids: cars.map((car) => car.id),
    },
  };
}
