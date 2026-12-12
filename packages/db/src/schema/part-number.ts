/**
 * `part_numbers` — the alternative, cross-reference and OEM numbers a part is
 * known by. A part carries many; the triple (part, number, manufacturer) is
 * unique so the same number is not recorded twice for one part.
 */
export type PartNumber = {
  id: string;
  part_id: string;
  number: string;
  manufacturer: string | null;
  number_type: string | null;
};
