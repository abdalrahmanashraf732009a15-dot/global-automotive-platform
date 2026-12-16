/**
 * Order 056 / WP41 — one configuration per EPA row, with every value tied to that row.
 *
 * A configuration in this schema is a trim with an engine, a transmission and a drivetrain. The EPA
 * file is exactly that: one row per certified configuration, with the trim label it publishes, the
 * model year, displacement, cylinders, transmission and drive. So this file does not derive a
 * generation, a trim name or a power figure - it copies the row, and the only thing it computes is
 * a readable row name, from the fields the row already has.
 *
 * What it deliberately does not do:
 * - no power_hp, no torque: the EPA file publishes none, and 150 + i * 50 is not a source;
 * - no price: none published here;
 * - no fuel_consumption_km_per_l: the file publishes mpg, and converting it would put a figure in
 *   the record that no source prints. The mpg figure is in the raw extract for whoever adds the
 *   conversion rule and its unit to the schema;
 * - no drivetrain_code where the vocabulary has no honest value ("4-Wheel Drive" is not "AWD"):
 *   the field stays out and is named in `unavailable`.
 */
import { field, tidyName, type EpaRow } from './scale-sources.js';

/** The newest model years a model carries. Two, so a model that is between facelifts keeps both. */
export const MODEL_YEARS_PER_MODEL = 2;

/** A cap on rows per model, so one 40-configuration truck does not dwarf the catalogue. */
export const MAX_CONFIGS_PER_MODEL = 8;

/** EPA "atvType" values that name an electrified powertrain. FFV, Bifuel and Diesel are not one. */
export const ELECTRIFIED = new Set(['EV', 'Hybrid', 'Plug-in Hybrid', 'FCV', 'eFCV']);

/** The drive strings the controlled drivetrain vocabulary can carry, and nothing else. */
export const DRIVETRAIN_CODES: Record<string, string> = {
  'Front-Wheel Drive': 'FWD',
  'Rear-Wheel Drive': 'RWD',
  'All-Wheel Drive': 'AWD',
};

export interface Variant {
  name: string;
  source_id: string;
  verification_status: 'unverified';
  fields: Record<string, Record<string, unknown>>;
  unavailable: string[];
}

function numberInRange(raw: string, low: number, high: number): number | null {
  const value = Number.parseFloat(raw);
  if (!Number.isFinite(value) || value < low || value > high) return null;
  return value;
}

function integerInRange(raw: string, low: number, high: number): number | null {
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value) || value < low || value > high) return null;
  return value;
}

/** A name that is unique inside one model file, built from what the row publishes. */
function uniqueName(candidates: string[], used: Set<string>): string {
  for (const candidate of candidates) {
    if (!used.has(candidate)) {
      used.add(candidate);
      return candidate;
    }
  }
  let index = 2;
  while (used.has(`${candidates[0]} (${index})`)) index += 1;
  const name = `${candidates[0]} (${index})`;
  used.add(name);
  return name;
}

/**
 * The configurations of one model, newest model year first.
 *
 * `schemaFields` is the dataset's own field list (data/schema/fields.json), so `unavailable` is the
 * exact complement of what the row published and cannot drift from the schema.
 */
export function buildConfigurations(
  rows: EpaRow[],
  schemaFields: string[],
  modelName: string,
): Variant[] {
  const years = [...new Set(rows.map((row) => row.year))].sort((a, b) => b - a);
  const usedYears = new Set(years.slice(0, MODEL_YEARS_PER_MODEL));
  const chosen = rows
    .filter((row) => usedYears.has(row.year))
    .sort((a, b) => b.year - a.year || Number(a.id) - Number(b.id));

  const used = new Set<string>();
  const variants: Variant[] = [];

  for (const row of chosen) {
    if (variants.length >= MAX_CONFIGS_PER_MODEL) break;
    const record = `EPA record ${row.id} (${row.year} ${modelName})`;
    const label = tidyName(row.model) || tidyName(row.base_model);
    const fields: Record<string, Record<string, unknown>> = {};

    const displacement = numberInRange(row.displacement_l, 0.5, 8.5);
    const cylinders = integerInRange(row.cylinders, 2, 16);
    const driveCode = DRIVETRAIN_CODES[row.drive] ?? null;

    fields.model_year = field(row.year, `${record}: year=${row.year}`);
    if (row.vehicle_class !== '') {
      fields.body_style = field(row.vehicle_class, `${record}: VClass=${row.vehicle_class}`);
    }
    if (row.fuel_type !== '') {
      fields.fuel_type = field(row.fuel_type, `${record}: fuelType1=${row.fuel_type}`);
    }
    if (ELECTRIFIED.has(row.atv_type)) {
      fields.electrification = field(row.atv_type, `${record}: atvType=${row.atv_type}`);
    }
    if (displacement !== null) {
      fields.displacement_l = field(displacement, `${record}: displ=${row.displacement_l} L`, 'L');
    }
    if (cylinders !== null) {
      fields.cylinders = field(cylinders, `${record}: cylinders=${row.cylinders}`);
    }
    if (row.transmission !== '') {
      fields.transmission = field(row.transmission, `${record}: trany=${row.transmission}`);
    }
    if (row.drive !== '') {
      fields.drivetrain = field(row.drive, `${record}: drive=${row.drive}`);
    }
    if (driveCode) {
      fields.drivetrain_code = field(
        driveCode,
        `${record}: drive=${row.drive}, read as ${driveCode}`,
      );
    }

    const name = uniqueName(
      [
        usedYears.size > 1 ? `${label} ${row.year}` : label,
        `${label} ${row.year} ${row.displacement_l !== '' ? `${row.displacement_l}L` : row.fuel_type}`,
        `${label} ${row.year} ${row.displacement_l !== '' ? `${row.displacement_l}L` : row.fuel_type} ${row.drive}`,
        `${label} ${row.year} ${row.displacement_l}L ${row.cylinders}-cyl ${row.drive}`,
        `${label} ${row.year} EPA ${row.id}`,
      ].map((candidate) => tidyName(candidate)),
      used,
    );

    variants.push({
      name,
      source_id: 'epa-fueleconomy-vehicles',
      verification_status: 'unverified',
      fields,
      unavailable: schemaFields.filter((key) => !(key in fields)),
    });
  }

  return variants;
}
