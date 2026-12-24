import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ListVehiclesDto } from './list-vehicles.dto';

/** The catalogue's own parameters, validated without a database. */
const build = (raw: Record<string, unknown>): ListVehiclesDto =>
  plainToInstance(ListVehiclesDto, raw);

const failed = async (raw: Record<string, unknown>): Promise<string[]> =>
  (await validate(build(raw))).map((error) => error.property);

describe('ListVehiclesDto — the catalogue parameters', () => {
  it('accepts fifty values on one key and refuses fifty-one', async () => {
    const fifty = Array.from({ length: 50 }, (_, index) => `body-${index}`);
    expect(await failed({ bodyLike: fifty })).toEqual([]);
    expect(await failed({ bodyLike: [...fifty, 'one-more'] })).toEqual(['bodyLike']);
  });

  it('refuses a value longer than the stored column', async () => {
    expect(await failed({ bodyLike: ['x'.repeat(33)] })).toEqual(['bodyLike']);
    expect(await failed({ fuelAny: ['x'.repeat(33)] })).toEqual(['fuelAny']);
    expect(await failed({ transmissionAny: ['x'.repeat(33)] })).toEqual(['transmissionAny']);
  });

  it('takes a single occurrence as a one-value list', async () => {
    const dto = build({ bodyLike: 'suv' });
    expect(dto.bodyLike).toEqual(['suv']);
    expect(await failed({ bodyLike: 'suv' })).toEqual([]);
  });

  it('refuses the exact key and its multi-value sibling together', async () => {
    expect(await failed({ body: 'suv', bodyLike: ['suv'] })).toEqual(['body']);
    expect(await failed({ fuel: 'petrol', fuelAny: ['petrol'] })).toEqual(['fuel']);
    expect(await failed({ transmission: 'manual', transmissionAny: ['manual'] })).toEqual([
      'transmission',
    ]);
  });

  it('still accepts the legacy exact keys on their own', async () => {
    expect(await failed({ body: 'suv', fuel: 'petrol', transmission: 'manual' })).toEqual([]);
  });

  it('reads the page guard and the range keys', async () => {
    expect(await failed({ yearFrom: 2018, yearTo: 2024 })).toEqual([]);
    expect(await failed({ yearFrom: 1800 })).toEqual(['yearFrom']);
    expect(await failed({ minPower: 0 })).toEqual([]);
    expect(await failed({ minPower: 2001 })).toEqual(['minPower']);
    expect(await failed({ category: 'suv' })).toEqual([]);
    expect(await failed({ category: 'spaceship' })).toEqual(['category']);
  });

  it('reads the stable-order flag as a boolean, absent when not sent', async () => {
    expect(build({ stableOrder: 'true' }).stableOrder).toBe(true);
    expect(build({ stableOrder: 'false' }).stableOrder).toBe(false);
    expect(build({}).stableOrder).toBeUndefined();
  });
});
