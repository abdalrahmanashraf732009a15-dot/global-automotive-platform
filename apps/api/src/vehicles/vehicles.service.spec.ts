import type { MediaService } from '../media/media.service';
import { ListVehiclesDto } from './list-vehicles.dto';
import { VehiclesService } from './vehicles.service';

/** The list's SQL, read without a database: the statement is the contract. */
interface Captured {
  sql: string;
  params: unknown[];
}

const serviceFor = (captured: Captured[]): VehiclesService =>
  new VehiclesService(
    {
      query: async (sql: string, params: unknown[] = []) => {
        captured.push({ sql, params });
        return sql.includes('count(*)::int AS n') ? [{ n: 0 }] : [];
      },
    } as never,
    {} as MediaService,
  );

const listSql = async (dto: Partial<ListVehiclesDto>): Promise<Captured> => {
  const captured: Captured[] = [];
  await serviceFor(captured).list(Object.assign(new ListVehiclesDto(), dto));
  return captured[0];
};

describe('VehiclesService — the catalogue parameters in SQL', () => {
  it('keeps the shared catalogue order untouched when no stable order is asked for', async () => {
    const { sql } = await listSql({ sort: 'make', take: 6, skip: 0 });
    expect(sql).toContain(
      'row_number() OVER (ORDER BY b.name, vm.name, py.model_year DESC, t.name) AS rn',
    );
    expect(sql).not.toContain(', vc.id) AS rn');
  });

  it('appends a unique column only when the caller asks for it', async () => {
    const { sql } = await listSql({ sort: 'make', take: 6, skip: 0, stableOrder: true });
    expect(sql).toContain(
      'row_number() OVER (ORDER BY b.name, vm.name, py.model_year DESC, t.name, vc.id) AS rn',
    );
    expect(sql).toContain('ORDER BY b.name, vm.name, py.model_year DESC, t.name, vc.id');
  });

  it('matches a body style as a substring and escapes the wildcards in a value', async () => {
    const { sql, params } = await listSql({ bodyLike: ['Suv', '50%_off'] });
    expect(sql).toContain('lower(vm.body_style) LIKE $1');
    expect(sql).toContain('lower(vm.body_style) LIKE $2');
    expect(params).toContain('%suv%');
    expect(params).toContain('%50\\%\\_off%');
  });

  it('drops empty values instead of matching everything', async () => {
    const { sql } = await listSql({ bodyLike: ['', '   '] });
    expect(sql).not.toContain('vm.body_style');
  });

  it('matches several exact fuel and transmission values in one comparison', async () => {
    const fuel = await listSql({ fuelAny: ['Petrol', 'petrol (gasoline)'] });
    expect(fuel.sql).toContain('lower(e.fuel_type) = ANY(');
    expect(fuel.params).toContainEqual(['petrol', 'petrol (gasoline)']);

    const gear = await listSql({ transmissionAny: ['Manual'] });
    expect(gear.sql).toContain('lower(tr.type) = ANY(');
    expect(gear.params).toContainEqual(['manual']);
  });

  it('reads the year range, the power floor and the tab predicates', async () => {
    const range = await listSql({ yearFrom: 2018, yearTo: 2024 });
    expect(range.sql).toContain('py.model_year >= $1');
    expect(range.sql).toContain('py.model_year <= $2');

    const power = await listSql({ minPower: 200 });
    expect(power.sql).toContain('coalesce(ec.power_hp, 0) >= $1');

    const zero = await listSql({ minPower: 0 });
    expect(zero.sql).not.toContain('coalesce(ec.power_hp, 0) >=');

    const sporty = await listSql({ category: 'sporty' });
    expect(sporty.sql).toContain("lower(vm.segment) LIKE '%sport%'");

    const sports = await listSql({ category: 'sports' });
    expect(sports.sql).toContain("lower(vm.segment) = 'sports'");
  });

  it('keeps the legacy exact keys exactly as they were', async () => {
    const { sql, params } = await listSql({ body: 'suv', fuel: 'petrol', transmission: 'manual' });
    expect(sql).toContain('lower(vm.body_style) = $1');
    expect(sql).toContain('lower(e.fuel_type) = $2');
    expect(sql).toContain('lower(tr.type) = $3');
    expect(params).toEqual(['suv', 'petrol', 'manual']);
  });
});
