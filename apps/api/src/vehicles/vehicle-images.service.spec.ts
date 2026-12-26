import type { Db } from '../db/db.module';
import { VehicleImagesService } from './vehicle-images.service';

/** A database stub: it records the statement and answers with the rows it was given. */
function stubDb(rows: unknown[]): { db: Db; calls: { sql: string; params: unknown[] }[] } {
  const calls: { sql: string; params: unknown[] }[] = [];
  const db = {
    query: async (sql: string, params: unknown[] = []) => {
      calls.push({ sql, params });
      return rows;
    },
  } as unknown as Db;
  return { db, calls };
}

const ROW = {
  id: 'image-1',
  view_type: 'exterior',
  angle: 'front-three-quarter',
  color_name: 'Blue',
  is_primary: true,
  alt_text: 'Fixture One, front three-quarter view',
  status: 'published',
  display_status: 'displayed' as const,
  display_status_reason: 'owner approved the licensed photograph on 11 December 2026',
  storage_key: 'images/vehicles/fixture.jpg',
  license_type: 'manufacturer_press',
};

describe('VehicleImagesService', () => {
  it('lists every picture of the car with its publish state and display decision', async () => {
    const { db, calls } = stubDb([ROW]);
    const service = new VehicleImagesService(db);

    const images = await service.listForVehicle('vc-1');

    expect(calls[0].params).toEqual(['vc-1']);
    expect(calls[0].sql).toContain('JOIN vehicle_images i');
    expect(calls[0].sql).not.toContain("display_status = 'displayed'");
    expect(images).toEqual([
      {
        id: 'image-1',
        viewType: 'exterior',
        angle: 'front-three-quarter',
        colorName: 'Blue',
        isPrimary: true,
        altText: 'Fixture One, front three-quarter view',
        publishStatus: 'published',
        displayStatus: 'displayed',
        displayStatusReason: 'owner approved the licensed photograph on 11 December 2026',
      },
    ]);
  });

  it('keeps a picture that was never displayed in the inspection list', async () => {
    const { db } = stubDb([
      { ...ROW, display_status: 'not_displayed', display_status_reason: null },
    ]);
    const images = await new VehicleImagesService(db).listForVehicle('vc-1');
    expect(images[0].displayStatus).toBe('not_displayed');
    expect(images[0].displayStatusReason).toBeNull();
  });

  it('serves only displayed, published pictures for the page', async () => {
    const { db, calls } = stubDb([ROW]);

    const images = await new VehicleImagesService(db).findServableByVehicle('vc-1');

    expect(calls[0].sql).toContain("i.display_status = 'displayed'");
    expect(calls[0].sql).toContain("i.status = 'published'");
    expect(images).toEqual([
      {
        id: 'image-1',
        url: 'images/vehicles/fixture.jpg',
        altText: 'Fixture One, front three-quarter view',
        badge: null,
        displayStatus: 'displayed',
        displayStatusReason: 'owner approved the licensed photograph on 11 December 2026',
      },
    ]);
  });

  it('drops a generated picture the database let through without a stated reason', async () => {
    const { db } = stubDb([
      { ...ROW, license_type: 'project_generated', display_status_reason: 'owner approved' },
    ]);
    const images = await new VehicleImagesService(db).findServableByVehicle('vc-1');
    expect(images).toEqual([]);
  });

  it('badges a generated picture whose reason names generation', async () => {
    const { db } = stubDb([
      {
        ...ROW,
        license_type: 'project_generated',
        display_status_reason: 'owner approved the AI render',
      },
    ]);
    const images = await new VehicleImagesService(db).findServableByVehicle('vc-1');
    expect(images).toHaveLength(1);
    expect(images[0].badge).toBe('AI-generated');
  });

  it('returns nothing when the car has no pictures', async () => {
    const { db } = stubDb([]);
    expect(await new VehicleImagesService(db).findServableByVehicle('vc-1')).toEqual([]);
    expect(await new VehicleImagesService(db).listForVehicle('vc-1')).toEqual([]);
  });
});
