/**
 * The search page's facets, built from the catalogue the API returned.
 *
 * Kept out of the page so the one rule that matters can be tested: a model is
 * identified by its brand and its slug together, never by the slug alone.
 *
 * Until 0046 a model slug was unique across the whole catalogue, so `duster`
 * named one car. It is now unique inside its brand: Renault sells a Duster and so
 * does Dacia. Keying this map by the slug alone dropped whichever of the two the
 * loop reached second, so the second brand's model never appeared in its group,
 * and two options ended up sharing one React key.
 */

export type Facets = {
  makes: { slug: string; name: string }[];
  models: { slug: string; name: string; makeSlug: string; makeName: string }[];
  years: number[];
  bodies: string[];
  fuels: string[];
  transmissions: string[];
  drivetrains: string[];
  seats: number[];
  doors: number[];
  /** The catalogue category tabs at least one row matches. */
  categories: string[];
  /** The strongest stated power in hp, or null when no row states one. */
  maxPower: number | null;
};

/** A facet's own row: the fields buildFacets reads, and nothing else. */
export type FacetSource = {
  make: string;
  makeSlug: string;
  model: string;
  modelSlug: string;
  year: number | null;
  bodyStyle?: string | null;
  fuelType?: string | null;
  transmissionType?: string | null;
  drivetrainName?: string | null;
  seats?: number | null;
  doors?: number | null;
  segment?: string | null;
  powerHp?: number | null;
};

/** The six category values the API's `category` filter accepts. A facet may
 *  only offer one of these: anything else would send the page to a 400. */
const KNOWN_CATEGORIES = new Set(['suv', 'sports', 'luxury', 'electric', 'sporty', 'hybrid']);

/** Which catalogue category tabs one row matches, by the same predicates the
 *  API's category filter uses (`CATEGORY_SQL` in vehicles.service): "sporty"
 *  reads the segment for "sport", so it includes "sports". */
function categoriesOf(v: FacetSource): string[] {
  const body = (v.bodyStyle ?? '').toLowerCase();
  const segment = (v.segment ?? '').toLowerCase();
  const fuel = (v.fuelType ?? '').toLowerCase();
  const matched: string[] = [];
  if (body.includes('suv')) matched.push('suv');
  if (segment === 'sports') matched.push('sports');
  if (segment === 'luxury') matched.push('luxury');
  if (fuel.includes('electric')) matched.push('electric');
  if (segment.includes('sport')) matched.push('sporty');
  if (fuel.includes('hybrid')) matched.push('hybrid');
  return matched;
}

const SLUG = /^[a-z0-9-]{1,64}$/;

/** The body value a control may offer for one stored body style, or null when the
 *  API could not answer it: it narrows body by a lowercase slug, so a value that
 *  is not one would send the page to a 400. Shared with the search page, which
 *  reads its facets from the API and has to keep the same rule. */
export function bodyFacetValue(bodyStyle: string | null | undefined): string | null {
  const body = (bodyStyle ?? '').toLowerCase();
  return SLUG.test(body) ? body : null;
}

/** The map key for one model: the brand and the slug, because the slug is per brand. */
export function modelKey(makeSlug: string, modelSlug: string): string {
  return `${makeSlug}:${modelSlug}`;
}

export function buildFacets(items: FacetSource[]): Facets {
  const makes = new Map<string, string>();
  const models = new Map<string, Facets['models'][number]>();
  const years = new Set<number>();
  const bodies = new Set<string>();
  const fuels = new Set<string>();
  const transmissions = new Set<string>();
  const drivetrains = new Set<string>();
  const seats = new Set<number>();
  const doors = new Set<number>();
  const categories = new Set<string>();
  let maxPower: number | null = null;
  for (const v of items) {
    if (v.makeSlug) makes.set(v.makeSlug, v.make);
    if (v.modelSlug) {
      const key = modelKey(v.makeSlug, v.modelSlug);
      if (!models.has(key)) {
        models.set(key, {
          slug: v.modelSlug,
          name: v.model,
          makeSlug: v.makeSlug,
          makeName: v.make,
        });
      }
    }
    if (v.year != null) years.add(v.year);
    /* The API narrows body by a lowercase slug and fuel and transmission by their
       own text, so a value it could not answer is not offered here. */
    const body = bodyFacetValue(v.bodyStyle);
    if (body !== null) bodies.add(body);
    const fuel = (v.fuelType ?? '').toLowerCase();
    if (fuel && fuel.length <= 32) fuels.add(fuel);
    const gear = (v.transmissionType ?? '').toLowerCase();
    if (gear && gear.length <= 32) transmissions.add(gear);
    const drive = (v.drivetrainName ?? '').toLowerCase();
    if (drive && drive.length <= 32) drivetrains.add(drive);
    if (v.seats != null) seats.add(v.seats);
    if (v.doors != null) doors.add(v.doors);
    for (const category of categoriesOf(v)) categories.add(category);
    if (v.powerHp != null && Number.isFinite(v.powerHp) && v.powerHp > 0) {
      maxPower = maxPower === null ? v.powerHp : Math.max(maxPower, v.powerHp);
    }
  }
  return {
    makes: [...makes]
      .map(([slug, name]) => ({ slug, name }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    models: [...models.values()].sort((a, b) => a.name.localeCompare(b.name)),
    years: [...years].sort((a, b) => b - a),
    bodies: [...bodies].sort(),
    fuels: [...fuels].sort(),
    transmissions: [...transmissions].sort(),
    drivetrains: [...drivetrains].sort(),
    seats: [...seats].sort((a, b) => a - b),
    doors: [...doors].sort((a, b) => a - b),
    categories: [...categories].sort(),
    maxPower,
  };
}

/** The API's answer, in the shape this module already types.
 *
 * The values are the stored text and stay that way: two spellings of one fuel are
 * two options here, and the page sends back exactly the string it was given. The
 * order the API returned is kept; the page sorts the brands for the reader's
 * language, which is the one thing this layer cannot know.
 */
export function facetsFromApi(raw: {
  makes: { slug: string; name: string }[];
  models: { slug: string; name: string; makeSlug: string; makeName: string }[];
  years: number[];
  bodies: string[];
  fuels: string[];
  transmissions: string[];
  drivetrains?: string[];
  seats?: number[];
  doors?: number[];
  categories?: string[];
  maxPower?: number | null;
}): Facets {
  /* A control may only offer a value the API can answer: body/fuel/
     transmission filters cap each value at 32 characters, and body must be
     a lowercase slug. A longer stored phrase offered here would send the
     page to a 400 (catalogue unavailable) when clicked. */
  const strings = (values: string[]): string[] =>
    values.filter(
      (value): value is string => typeof value === 'string' && value !== '' && value.length <= 32,
    );
  const years = raw.years.filter((year): year is number => Number.isFinite(year));
  return {
    makes: raw.makes
      .filter((make) => typeof make.slug === 'string' && make.slug !== '')
      .map((make) => ({ slug: make.slug, name: make.name ?? make.slug })),
    models: raw.models
      .filter((model) => typeof model.slug === 'string' && model.slug !== '')
      .map((model) => ({
        slug: model.slug,
        name: model.name ?? model.slug,
        makeSlug: model.makeSlug ?? '',
        makeName: model.makeName ?? model.makeSlug ?? '',
      })),
    years,
    bodies: strings(raw.bodies).filter((body) => bodyFacetValue(body) === body),
    fuels: strings(raw.fuels),
    transmissions: strings(raw.transmissions),
    drivetrains: strings(raw.drivetrains ?? []),
    seats: (raw.seats ?? []).filter((n) => Number.isFinite(n)).sort((a, b) => a - b),
    doors: (raw.doors ?? []).filter((n) => Number.isFinite(n)).sort((a, b) => a - b),
    /* Only the six values the category filter accepts, each once, in the order
       the API sent them; the page re-orders them as the catalogue tabs do. */
    categories: [...new Set(strings(raw.categories ?? []))].filter((category) =>
      KNOWN_CATEGORIES.has(category),
    ),
    maxPower:
      raw.maxPower != null && Number.isFinite(raw.maxPower) && raw.maxPower > 0
        ? Math.min(raw.maxPower, 2000)
        : null,
  };
}
