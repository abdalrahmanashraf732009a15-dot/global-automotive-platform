/**
 * Turns a manufacturer catalogue PDF into the figures it prints, with the page each one came from
 * and a confidence that says how strong the text match was.
 *
 * Three rules decide everything here.
 *
 * 1. **A figure exists only if the document prints it.** A field the page does not carry comes back
 *    `value: null, page: null, confidence: 0`. There is no default, no inference from another
 *    field, and no filling from a neighbouring model year. Order 012's rule — no fabricated value —
 *    is why the null path is the common path here, not the error path.
 * 2. **Every extracted figure carries its provenance**: the `source_id` of the registered document,
 *    the page it was printed on, and the line it was read from. `confidence` is the strength of the
 *    text match on a 0–1 scale. It is not the database's approval confidence (0012: an integer
 *    90–100 that only a reviewer can set through `fn_approve_verified`), and nothing here marks a
 *    row verified. An extraction is a candidate for a reviewer, never an approval.
 * 3. **A number that fails its own check is dropped, not corrected.** A value outside the
 *    template's plausible range, a value that will not parse, or a figure whose unit is missing
 *    when the field requires one goes under `rejected` and the field stays null. A wrong figure is
 *    worse than an empty one, because a wrong figure is the one a reviewer signs off by accident.
 *
 * The templates are YAML, read by the small subset loader below: block mappings, block sequences,
 * plain and quoted scalars, inline lists of scalars, and whole-line `#` comments. No anchors, no
 * multi-line scalars, no flow mappings. A template that needs those has outgrown this loader, and
 * the loader says which line it could not read instead of guessing at it.
 *
 * Nothing here writes to the database, reads the network, or knows what a model year is. It takes a
 * document, a template and a registered source key, and returns what the document says.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  parsePdfPages,
  type ParsedPdfDocument,
  type PdfPage,
  type PdfStructure,
} from './parser.js';

/**
 * The columns a template may name, per table. The allow-list is the schema's own column names, so a
 * template cannot invent a field the catalogue has nowhere to put; a target outside this map is
 * refused when the template is loaded rather than discovered at write time.
 */
export const TARGET_COLUMNS: Readonly<Record<string, readonly string[]>> = {
  engines: [
    'engine_code',
    'name',
    'layout',
    'cylinders',
    'displacement_cc',
    'aspiration',
    'fuel_type',
  ],
  engine_configurations: [
    'name',
    'power_hp',
    'power_kw',
    'torque_nm',
    'max_rpm',
    'emissions_standard',
    'electrification',
  ],
  dimensions: [
    'length_mm',
    'width_mm',
    'height_mm',
    'wheelbase_mm',
    'front_track_mm',
    'rear_track_mm',
    'ground_clearance_mm',
    'curb_weight_kg',
    'gross_weight_kg',
    'cargo_volume_l',
    'fuel_tank_l',
  ],
  vehicle_configurations: ['acceleration_0_100_s', 'price_amount'],
  trims: ['name', 'code'],
};

export type FieldType = 'integer' | 'decimal' | 'text';

export interface SpecTarget {
  table: string;
  column: string;
}

export interface TemplateField {
  key: string;
  target: SpecTarget;
  type: FieldType;
  /** The unit the template expects, printed in the output. Null for a text field. */
  unit: string | null;
  /** Candidate spellings of the label, copied from documents that print it. */
  labels: readonly string[];
  /** Spellings of the unit that count as the unit being printed. */
  unitAliases: readonly string[];
  /** True when the figure means nothing without its unit: "Max output 375" says 375 of what. */
  unitRequired: boolean;
  /** 1-based: which number on the line is this field's, for lines that print several. */
  valueIndex: number;
  /** The plausible range. A candidate outside it is refused, never clamped. */
  range: { min: number; max: number } | null;
}

export interface PdfTemplate {
  id: string;
  brand: string;
  languages: readonly string[];
  notes: string | null;
  fields: readonly TemplateField[];
}

export type RejectionReason = 'unparsable' | 'out_of_range' | 'unit_missing';

export interface Rejection {
  page: number;
  line: string;
  reason: RejectionReason;
}

export interface SpecConflict {
  page: number;
  value: number | string;
  confidence: number;
}

export interface ExtractedSpec {
  key: string;
  target: SpecTarget;
  type: FieldType;
  unit: string | null;
  value: number | string | null;
  /** 1-based page the kept value was printed on; null when nothing was extracted. */
  page: number | null;
  /** 0 when nothing was found. See the rubric in README.md. */
  confidence: number;
  /** The line the value was read from, verbatim, so a reviewer can find it. */
  evidence: string | null;
  source_id: string;
  /** Candidates that were refused, so a miss can be told from a document that says nothing. */
  rejected: Rejection[];
  /** The same field printed differently on another page. Kept apart, never averaged. */
  conflicts: SpecConflict[];
}

export interface CatalogExtraction {
  template_id: string;
  brand: string;
  source_id: string;
  document: {
    page_count: number;
    structure: PdfStructure;
    encrypted: boolean;
    decoded_streams: number;
    skipped_streams: number;
    note: string;
  };
  counts: {
    fields: number;
    found: number;
    missing: number;
    rejected: number;
    conflicts: number;
  };
  specs: ExtractedSpec[];
}

interface Candidate {
  page: number;
  value: number | string;
  confidence: number;
  evidence: string;
}

interface ParsedValue {
  value: number | string;
  unitPresent: boolean;
}

type ParseResult = ParsedValue | { reason: RejectionReason };

interface YamlLine {
  indent: number;
  content: string;
}

/**
 * Extracts every field of the template from the document. `sourceId` is the registered key of the
 * document (a `data_sources` key such as `bmw-press-spec-sheet`), and it is required: a figure with
 * no source is a figure nobody can check, which is the one thing this pipeline must not produce.
 */
export function extractFromPdf(
  buffer: Uint8Array,
  template: PdfTemplate,
  options: { sourceId: string },
): CatalogExtraction {
  return extractFromDocument(parsePdfPages(buffer), template, options);
}

export function extractFromDocument(
  document: ParsedPdfDocument,
  template: PdfTemplate,
  options: { sourceId: string },
): CatalogExtraction {
  const sourceId = options.sourceId.trim();
  if (sourceId === '') {
    throw new Error(
      'a source_id is required: register the document in source-registry.ts and pass its key',
    );
  }
  const specs = template.fields.map((field) => extractField(field, document.pages, sourceId));
  return {
    template_id: template.id,
    brand: template.brand,
    source_id: sourceId,
    document: {
      page_count: document.pageCount,
      structure: document.structure,
      encrypted: document.encrypted,
      decoded_streams: document.decodedStreams,
      skipped_streams: document.skippedStreams,
      note: document.note,
    },
    counts: {
      fields: specs.length,
      found: specs.filter((spec) => spec.value !== null).length,
      missing: specs.filter((spec) => spec.value === null).length,
      rejected: specs.filter((spec) => spec.value === null && spec.rejected.length > 0).length,
      conflicts: specs.filter((spec) => spec.conflicts.length > 0).length,
    },
    specs,
  };
}

function extractField(
  field: TemplateField,
  pages: readonly PdfPage[],
  sourceId: string,
): ExtractedSpec {
  const candidates: Candidate[] = [];
  const rejected: Rejection[] = [];
  for (const page of pages) {
    const found = findOnPage(field, page);
    if (found.candidate !== null) candidates.push(found.candidate);
    rejected.push(...found.rejected);
  }
  if (candidates.length === 0) {
    return {
      key: field.key,
      target: field.target,
      type: field.type,
      unit: field.unit,
      value: null,
      page: null,
      confidence: 0,
      evidence: null,
      source_id: sourceId,
      rejected,
      conflicts: [],
    };
  }
  const ranked = [...candidates].sort(
    (left, right) => right.confidence - left.confidence || left.page - right.page,
  );
  const best = ranked[0];
  const conflicts = candidates
    .filter((candidate) => candidate.value !== best.value)
    .map((candidate) => ({
      page: candidate.page,
      value: candidate.value,
      confidence: candidate.confidence,
    }));
  return {
    key: field.key,
    target: field.target,
    type: field.type,
    unit: field.unit,
    value: best.value,
    page: best.page,
    confidence: best.confidence,
    evidence: best.evidence,
    source_id: sourceId,
    rejected,
    conflicts,
  };
}

function findOnPage(
  field: TemplateField,
  page: PdfPage,
): { candidate: Candidate | null; rejected: Rejection[] } {
  const rejected: Rejection[] = [];
  for (let index = 0; index < page.lines.length; index += 1) {
    const line = page.lines[index];
    const hit = matchLabel(field, line);
    if (hit === null) continue;
    const sameLine = parseValue(field, hit.rest);
    if ('value' in sameLine) {
      return {
        candidate: {
          page: page.page,
          value: sameLine.value,
          confidence: confidenceFor(hit.position, sameLine.unitPresent),
          evidence: line,
        },
        rejected,
      };
    }
    rejected.push({ page: page.page, line, reason: sameLine.reason });
    // A label alone on its line, with the figure under it, is the layout of a two-column spec
    // table. It is read, and it is worth less than a figure printed beside its label. The figure
    // under the label is read only when the label's own line carries nothing else: a line that
    // holds text the field could not use is a line for another field, not a column heading.
    if (!labelAlone(hit.rest)) continue;
    const next = page.lines[index + 1];
    if (next === undefined) continue;
    const following = parseValue(field, next);
    if ('value' in following) {
      return {
        candidate: {
          page: page.page,
          value: following.value,
          confidence: 0.6,
          evidence: `${line} / ${next}`,
        },
        rejected,
      };
    }
  }
  return { candidate: null, rejected };
}

interface LabelHit {
  position: 'start' | 'inside';
  rest: string;
}

function matchLabel(field: TemplateField, line: string): LabelHit | null {
  for (const label of field.labels) {
    if (label.trim() === '') continue;
    const pattern = new RegExp(labelPattern(label).source, 'gi');
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(line)) !== null) {
      const before = line[match.index - 1];
      const after = line[match.index + match[0].length];
      const startsWord = before === undefined || !/[A-Za-z0-9]/.test(before);
      // `Length` must not match `Lengthwise`: the character after the label has to end the word.
      const endsWord = after === undefined || !/[A-Za-z0-9]/.test(after);
      if (startsWord && endsWord) {
        return {
          position: match.index === 0 ? 'start' : 'inside',
          rest: line.slice(match.index + match[0].length),
        };
      }
      pattern.lastIndex = match.index + 1;
    }
  }
  return null;
}

/**
 * A label as a pattern: case-insensitive, any run of spaces between words, and any dash spelling,
 * because the same label is printed with a hyphen in one document and an en dash in the next.
 */
function labelPattern(label: string): RegExp {
  const words = label
    .trim()
    .split(/\s+/)
    .map((word) =>
      word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[-\u2010-\u2015]/g, '[-\u2010-\u2015]'),
    );
  return new RegExp(words.join('\\s+'), 'i');
}

/** True when nothing but separators follows the label on its line. */
function labelAlone(rest: string): boolean {
  return rest.replace(/^[\s:|=·.,;()-]+/, '').trim() === '';
}

function confidenceFor(position: 'start' | 'inside', unitPresent: boolean): number {
  if (position === 'start') return unitPresent ? 1 : 0.9;
  return unitPresent ? 0.75 : 0.7;
}

/** A printed number: grouped thousands (`1,998` / `1.999`) or a plain figure with an optional part. */
const NUMBER = /\d{1,3}(?:[.,]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?/g;

function parseValue(field: TemplateField, rest: string): ParseResult {
  const cleaned = rest.replace(/^[\s:|=·.]+/, '').trim();
  if (cleaned === '') return { reason: 'unparsable' };
  if (field.type === 'text') {
    const value = cleaned.split(/\s{2,}|[|;]/)[0].trim();
    if (value === '') return { reason: 'unparsable' };
    return { value, unitPresent: false };
  }
  const numbers = [...cleaned.matchAll(NUMBER)];
  if (numbers.length === 0) return { reason: 'unparsable' };

  const withUnit = numbers.filter((match) => unitFollows(field, cleaned, match));
  if (field.unitRequired && withUnit.length === 0) {
    return { reason: 'unit_missing' };
  }
  const chosen = withUnit.length > 0 ? withUnit : numbers;
  const picked = chosen[Math.min(field.valueIndex, chosen.length) - 1];
  const value = parseNumber(picked[0], field.type);
  if (value === null) return { reason: 'unparsable' };
  if (field.range !== null && (value < field.range.min || value > field.range.max)) {
    return { reason: 'out_of_range' };
  }
  return { value, unitPresent: unitFollows(field, cleaned, picked) };
}

function unitFollows(field: TemplateField, line: string, match: RegExpMatchArray): boolean {
  if (field.unitAliases.length === 0) return false;
  const start = (match.index ?? 0) + match[0].length;
  const after = line
    .slice(start, start + 12)
    .trimStart()
    .toLowerCase();
  return field.unitAliases.some((alias) => {
    const needle = alias.toLowerCase();
    return after.startsWith(needle) && !/[a-z0-9]/.test(after.charAt(needle.length) || ' ');
  });
}

/**
 * Reads one printed number. Both conventions are handled because both are printed: `1,998` and
 * `1.999` are thousands separators when they group three digits, and `4,4` and `4.4` are decimals
 * otherwise. An integer field refuses a decimal rather than rounding it: rounding is inventing a
 * digit the document did not print.
 */
function parseNumber(raw: string, type: FieldType): number | null {
  const value = raw.trim();
  const lastComma = value.lastIndexOf(',');
  const lastDot = value.lastIndexOf('.');
  let decimalSeparator: ',' | '.' | null = null;
  if (lastComma >= 0 && lastDot >= 0) {
    decimalSeparator = lastComma > lastDot ? ',' : '.';
  } else if (lastComma >= 0 || lastDot >= 0) {
    const separator = lastComma >= 0 ? ',' : '.';
    const at = value.lastIndexOf(separator);
    const after = value.slice(at + 1);
    const before = value.slice(0, at).replace(/[.,]/g, '');
    decimalSeparator =
      after.length === 3 && before.length >= 1 && before.length <= 3 ? null : separator;
  }
  let normalized: string;
  if (decimalSeparator === null) {
    normalized = value.replace(/[.,]/g, '');
  } else {
    const grouping = decimalSeparator === ',' ? '.' : ',';
    normalized = value.split(grouping).join('').split(decimalSeparator).join('.');
  }
  if (!/^\d+(\.\d+)?$/.test(normalized)) return null;
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) return null;
  if (type === 'integer' && !Number.isInteger(parsed)) return null;
  return parsed;
}

/** Parses a template from its YAML text and refuses anything it cannot stand behind. */
export function loadTemplate(yamlText: string, source = 'template'): PdfTemplate {
  const parsed = parseYamlSubset(yamlText, source);
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error(`${source}: a template is a mapping with id, brand and fields`);
  }
  const mapping = parsed as Record<string, unknown>;
  const id = requireString(mapping, 'id', source);
  const brand = requireString(mapping, 'brand', source);
  const languages = stringList(mapping.languages, `${source}: languages`);
  const notes = typeof mapping.notes === 'string' ? mapping.notes : null;
  const rawFields = mapping.fields;
  if (!Array.isArray(rawFields) || rawFields.length === 0) {
    throw new Error(`${source}: fields must be a non-empty sequence`);
  }
  const fields: TemplateField[] = [];
  const keys = new Set<string>();
  for (const [index, rawField] of rawFields.entries()) {
    const where = `${source}: fields[${index}]`;
    if (typeof rawField !== 'object' || rawField === null || Array.isArray(rawField)) {
      throw new Error(`${where} is not a mapping`);
    }
    const field = rawField as Record<string, unknown>;
    const key = requireString(field, 'key', where);
    if (keys.has(key)) throw new Error(`${where}: the key "${key}" is used twice`);
    keys.add(key);
    const targetText = requireString(field, 'target', where);
    const target = parseTarget(targetText, where);
    const type = requireString(field, 'type', where);
    if (type !== 'integer' && type !== 'decimal' && type !== 'text') {
      throw new Error(`${where}: type must be integer, decimal or text (got "${type}")`);
    }
    const labels = stringList(field.labels, `${where}.labels`);
    if (labels.length === 0) {
      throw new Error(`${where}: a field with no labels can never match a line`);
    }
    const unit = type === 'text' ? null : optionalString(field.unit, `${where}.unit`);
    if (type !== 'text' && unit === null) {
      throw new Error(`${where}: a numeric field states the unit it prints`);
    }
    const unitAliases =
      field.unit_aliases === undefined
        ? []
        : stringList(field.unit_aliases, `${where}.unit_aliases`);
    const unitRequired = field.unit_required === undefined ? false : field.unit_required === true;
    if (field.unit_required !== undefined && typeof field.unit_required !== 'boolean') {
      throw new Error(`${where}.unit_required must be true or false`);
    }
    const valueIndex = field.value_index === undefined ? 1 : Number(field.value_index);
    if (!Number.isInteger(valueIndex) || valueIndex < 1) {
      throw new Error(`${where}.value_index must be a whole number from 1`);
    }
    let range: { min: number; max: number } | null = null;
    if (field.min !== undefined || field.max !== undefined) {
      const min = Number(field.min);
      const max = Number(field.max);
      if (!Number.isFinite(min) || !Number.isFinite(max) || min >= max) {
        throw new Error(`${where}: min and max must both be numbers with min < max`);
      }
      range = { min, max };
    }
    fields.push({
      key,
      target,
      type,
      unit,
      labels,
      unitAliases,
      unitRequired,
      valueIndex,
      range,
    });
  }
  return { id, brand, languages, notes, fields };
}

export function loadTemplateFile(path: string): PdfTemplate {
  return loadTemplate(readFileSync(path, 'utf8'), path);
}

function parseTarget(value: string, where: string): SpecTarget {
  const parts = value.split('.');
  if (parts.length !== 2) {
    throw new Error(`${where}: target must be written as table.column (got "${value}")`);
  }
  const [table, column] = parts;
  const columns = TARGET_COLUMNS[table];
  if (columns === undefined) {
    throw new Error(
      `${where}: "${table}" is not a table a template may write (${Object.keys(TARGET_COLUMNS).join(', ')})`,
    );
  }
  if (!columns.includes(column)) {
    throw new Error(`${where}: "${table}" has no column "${column}"`);
  }
  return { table, column };
}

function requireString(mapping: Record<string, unknown>, key: string, where: string): string {
  const value = mapping[key];
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${where}: "${key}" is required and must be a string`);
  }
  return value.trim();
}

function optionalString(value: unknown, where: string): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${where} must be a string`);
  }
  return value.trim();
}

function stringList(value: unknown, where: string): string[] {
  if (value === undefined || value === null) return [];
  if (typeof value === 'string') return [value];
  if (!Array.isArray(value)) throw new Error(`${where} must be a list`);
  return value.map((item) => {
    if (typeof item !== 'string') throw new Error(`${where} holds something that is not a string`);
    return item;
  });
}

/**
 * The YAML subset this project's templates use. It is deliberately small: block mappings, block
 * sequences, plain and quoted scalars, inline lists of scalars, whole-line comments. It refuses
 * what it does not support, naming the line, rather than reading a template differently from the
 * way the file looks.
 */
export function parseYamlSubset(text: string, source = 'yaml'): unknown {
  const lines: YamlLine[] = [];
  for (const [index, raw] of text.split('\n').entries()) {
    if (raw.includes('\t')) {
      throw new Error(`${source}:${index + 1}: a tab is not indentation in YAML`);
    }
    const trimmed = raw.trim();
    if (trimmed === '' || trimmed.startsWith('#')) continue;
    lines.push({ indent: raw.length - raw.trimStart().length, content: trimmed });
  }
  if (lines.length === 0) throw new Error(`${source}: nothing to read`);
  const [value, consumed] = parseBlock(lines, 0, lines[0].indent, source);
  if (consumed !== lines.length) {
    throw new Error(`${source}: unexpected indentation at "${lines[consumed].content}"`);
  }
  return value;
}

function parseBlock(
  lines: YamlLine[],
  start: number,
  indent: number,
  source: string,
): [unknown, number] {
  if (lines[start].content.startsWith('-')) return parseSequence(lines, start, indent, source);
  return parseMapping(lines, start, indent, source);
}

function parseSequence(
  lines: YamlLine[],
  start: number,
  indent: number,
  source: string,
): [unknown[], number] {
  const items: unknown[] = [];
  let index = start;
  while (
    index < lines.length &&
    lines[index].indent === indent &&
    lines[index].content.startsWith('-')
  ) {
    const content = lines[index].content.slice(1).trim();
    if (content === '') {
      const next = lines[index + 1];
      if (next === undefined || next.indent <= indent) {
        throw new Error(`${source}: a "-" with nothing under it`);
      }
      const [value, consumed] = parseBlock(lines, index + 1, next.indent, source);
      items.push(value);
      index = consumed;
      continue;
    }
    const entry = content.match(/^([A-Za-z_][A-Za-z0-9_-]*):(?:\s+(.*))?$/);
    if (entry === null) {
      items.push(parseScalar(content, source));
      index += 1;
      continue;
    }
    const mapping: Record<string, unknown> = {};
    let consumed: number;
    if (entry[2] === undefined || entry[2] === '') {
      const next = lines[index + 1];
      if (next === undefined || next.indent <= indent) {
        mapping[entry[1]] = null;
        consumed = index + 1;
      } else {
        const [value, afterValue] = parseBlock(lines, index + 1, next.indent, source);
        mapping[entry[1]] = value;
        consumed = afterValue;
      }
    } else {
      mapping[entry[1]] = parseScalar(entry[2], source);
      consumed = index + 1;
    }
    while (consumed < lines.length && lines[consumed].indent > indent) {
      const [child, afterChild] = parseMapping(lines, consumed, lines[consumed].indent, source);
      Object.assign(mapping, child);
      consumed = afterChild;
    }
    items.push(mapping);
    index = consumed;
  }
  return [items, index];
}

function parseMapping(
  lines: YamlLine[],
  start: number,
  indent: number,
  source: string,
): [Record<string, unknown>, number] {
  const mapping: Record<string, unknown> = {};
  let index = start;
  while (
    index < lines.length &&
    lines[index].indent === indent &&
    !lines[index].content.startsWith('-')
  ) {
    const match = lines[index].content.match(/^([A-Za-z_][A-Za-z0-9_-]*):(?:\s+(.*))?$/);
    if (match === null) {
      throw new Error(`${source}: not a "key: value" line: "${lines[index].content}"`);
    }
    const key = match[1];
    const inline = match[2];
    if (inline === undefined || inline === '') {
      const next = lines[index + 1];
      if (next === undefined || next.indent <= indent) {
        mapping[key] = null;
        index += 1;
        continue;
      }
      const [value, consumed] = parseBlock(lines, index + 1, next.indent, source);
      mapping[key] = value;
      index = consumed;
      continue;
    }
    mapping[key] = parseScalar(inline, source);
    index += 1;
  }
  return [mapping, index];
}

function parseScalar(raw: string, source: string): unknown {
  const value = raw.trim();
  if (value.startsWith('[')) {
    if (!value.endsWith(']')) {
      throw new Error(`${source}: an inline list must close on the same line: "${value}"`);
    }
    const inner = value.slice(1, -1).trim();
    if (inner === '') return [];
    return splitInlineList(inner).map((item) => parseScalar(item, source));
  }
  if (
    value.length > 1 &&
    ((value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'")))
  ) {
    return value.slice(1, -1);
  }
  if (value === 'null' || value === '~') return null;
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (/^-?\d+$/.test(value)) return Number.parseInt(value, 10);
  if (/^-?\d+\.\d+$/.test(value)) return Number.parseFloat(value);
  return value;
}

function splitInlineList(value: string): string[] {
  const items: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  for (const character of value) {
    if (quote !== null) {
      current += character;
      if (character === quote) quote = null;
      continue;
    }
    if (character === '"' || character === "'") {
      quote = character;
      current += character;
      continue;
    }
    if (character === ',') {
      items.push(current.trim());
      current = '';
      continue;
    }
    current += character;
  }
  if (current.trim() !== '') items.push(current.trim());
  return items;
}

function runCli(argv: readonly string[]): void {
  const flags = new Map<string, string>();
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    if (!flag.startsWith('--')) throw new Error(`unexpected argument "${flag}"`);
    const value = argv[index + 1];
    if (value === undefined) throw new Error(`${flag} needs a value`);
    flags.set(flag.slice(2), value);
    index += 1;
  }
  const pdfPath = flags.get('pdf');
  const templateArg = flags.get('template');
  const sourceId = flags.get('source-id');
  if (pdfPath === undefined || templateArg === undefined || sourceId === undefined) {
    throw new Error(
      'usage: extractor.ts --pdf <file.pdf> --template <id|path> --source-id <registered source key> [--out <file.json>]',
    );
  }
  const templatePath = templateArg.includes('/')
    ? templateArg
    : fileURLToPath(new URL(`./templates/${templateArg}.yaml`, import.meta.url));
  const extraction = extractFromPdf(readFileSync(pdfPath), loadTemplateFile(templatePath), {
    sourceId,
  });
  const json = `${JSON.stringify(extraction, null, 2)}\n`;
  const out = flags.get('out');
  if (out === undefined) {
    process.stdout.write(json);
    return;
  }
  writeFileSync(out, json);
  process.stderr.write(
    `${extraction.counts.found}/${extraction.counts.fields} field(s) found, ` +
      `${extraction.counts.rejected} refused, written to ${out}\n`,
  );
}

const invokedPath = process.argv[1];
if (invokedPath !== undefined && /(^|\/)extractor\.[cm]?ts$/.test(invokedPath)) {
  runCli(process.argv.slice(2));
}
