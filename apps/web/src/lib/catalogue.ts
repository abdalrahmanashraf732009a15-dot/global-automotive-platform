import data from '../data/cars-pass.json';

/**
 * The catalogue the site shows, from the one data file it ships.
 *
 * The file is the importer's input and the review snapshot: it carries every
 * record the data work has, including the ones still marked as drafts. A draft is
 * not a catalogue car, so it is filtered out here, once, instead of in five
 * pages that could each get it wrong. `catalogue_eligible` is the file's own
 * verdict on that; a record from an older file that predates the field is kept,
 * because the field's absence means "not marked", not "rejected".
 *
 * 152 records in, 109 out: 101 complete and 8 that carry a published price.
 */
type Row = { catalogue_eligible?: boolean };

const all = (data as unknown as { cars: Row[] }).cars;
const cars = all.filter((c) => c.catalogue_eligible !== false);

export const CATALOGUE = { ...(data as unknown as Record<string, unknown>), cars } as {
  cars: unknown[];
  count?: number;
  [key: string]: unknown;
};
