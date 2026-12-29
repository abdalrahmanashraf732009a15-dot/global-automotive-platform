import { toSummary } from './vehicles.service';

/**
 * The hop between the row and the card: which licence types make the catalogue
 * call a picture an illustration.
 *
 * The database writes 'project_generated' and the delivery manifest writes
 * 'generated-image'; both mean the same thing, and a card that recognised only
 * one of them would print a generated render with no line saying so.
 */
function row(imageLicenseType: string | null): never {
  return {
    id: 'car-1',
    make: 'Toyota',
    make_slug: 'toyota',
    model: 'Corolla',
    model_slug: 'corolla',
    year: 2024,
    trim: null,
    body_style: 'sedan',
    segment: null,
    stored_level: 1,
    effective_level: 1,
    verification_status: 'verified',
    engine_name: null,
    displacement_cc: null,
    fuel_name: null,
    power_hp: null,
    torque_nm: null,
    transmission_name: null,
    drive_name: null,
    acceleration_0_100_s: null,
    seats: null,
    doors: null,
    top_speed_kmh: null,
    image_key: '/cars/1001.jpg',
    image_alt: null,
    image_license_type: imageLicenseType,
  } as never;
}

describe('toSummary: the picture an illustration is', () => {
  it('marks the licence the database writes', () => {
    expect(toSummary(row('project_generated')).imageIllustrative).toBe(true);
  });

  it('marks the licence the manifest writes', () => {
    expect(toSummary(row('generated-image')).imageIllustrative).toBe(true);
  });

  it('does not mark a photograph', () => {
    expect(toSummary(row('manufacturer_press')).imageIllustrative).toBe(false);
  });

  it('does not mark a row with no licence', () => {
    expect(toSummary(row(null)).imageIllustrative).toBe(false);
  });
});
