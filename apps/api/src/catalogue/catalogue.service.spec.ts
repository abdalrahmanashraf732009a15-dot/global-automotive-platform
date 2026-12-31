import { CatalogueService } from './catalogue.service';

interface Row {
  kind: string;
  a: string | null;
  b: string | null;
  c: string | null;
  d: string | null;
}

const serviceFor = (rows: Row[]): CatalogueService =>
  new CatalogueService({ query: async () => rows } as never);

const row = (
  kind: string,
  a: string | null,
  b: string | null = null,
  c: string | null = null,
  d: string | null = null,
): Row => ({ kind, a, b, c, d });

describe('CatalogueService — the controls come from the records, as written', () => {
  it('keeps two spellings of one value as two options', async () => {
    const facets = await serviceFor([
      row('fuel', 'Petrol'),
      row('fuel', 'petrol'),
      row('fuel', 'Petrol (Gasoline)'),
    ]).facets();
    expect(facets.fuels).toEqual(['Petrol', 'petrol', 'Petrol (Gasoline)']);
  });

  it('does not truncate a long list at fifty', async () => {
    const many = Array.from({ length: 60 }, (_, index) => row('transmission', `Gearbox ${index}`));
    const facets = await serviceFor(many).facets();
    expect(facets.transmissions).toHaveLength(60);
    expect(facets.transmissions[59]).toBe('Gearbox 59');
  });

  it('keeps the stored text of a free-text transmission untouched', async () => {
    const facets = await serviceFor([
      row('transmission', '6-speed manual (with overdrive)'),
    ]).facets();
    expect(facets.transmissions).toEqual(['6-speed manual (with overdrive)']);
  });

  it('reads a brand and a model with the brand it belongs to', async () => {
    const facets = await serviceFor([
      row('make', 'bmw', 'BMW'),
      row('model', 'bmw-3-series', '3 Series', 'bmw', 'BMW'),
    ]).facets();
    expect(facets.makes).toEqual([{ slug: 'bmw', name: 'BMW' }]);
    expect(facets.models).toEqual([
      { slug: 'bmw-3-series', name: '3 Series', makeSlug: 'bmw', makeName: 'BMW' },
    ]);
  });

  it('reads a model year as a number and skips an empty value', async () => {
    const facets = await serviceFor([row('year', '2021'), row('body', null)]).facets();
    expect(facets.years).toEqual([2021]);
    expect(facets.bodies).toEqual([]);
  });

  it('reads drivetrain, seats and doors facets', async () => {
    const facets = await serviceFor([
      row('drivetrain', 'awd'),
      row('seats', '7'),
      row('doors', '5'),
    ]).facets();
    expect(facets.drivetrains).toEqual(['awd']);
    expect(facets.seats).toEqual([7]);
    expect(facets.doors).toEqual([5]);
  });

  it('reads category and strongest-power facets', async () => {
    const facets = await serviceFor([
      row('category', 'hybrid'),
      row('category', 'suv'),
      row('maxPower', '707.0'),
    ]).facets();
    expect(facets.categories).toEqual(['hybrid', 'suv']);
    expect(facets.maxPower).toBe(707);
  });

  it('answers with every list present even when the catalogue is empty', async () => {
    const facets = await serviceFor([]).facets();
    expect(facets).toEqual({
      makes: [],
      models: [],
      years: [],
      bodies: [],
      fuels: [],
      transmissions: [],
      drivetrains: [],
      seats: [],
      doors: [],
      categories: [],
      maxPower: null,
    });
  });
});
