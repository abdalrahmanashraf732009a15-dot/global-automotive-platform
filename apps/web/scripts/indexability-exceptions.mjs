/* Approved indexability exceptions, and the rule that applies them.
 *
 * The SEO gate treats <meta name="robots" content="noindex"> as a defect. Some
 * pages are deliberately out of the index, and the owner approves that in
 * .gate-config/indexability-exceptions.yaml. This module reads that file and
 * decides, per measured path, whether the noindex is approved, stale or a
 * defect. It is a small strict reader on purpose: the file has one shape, and a
 * typo in it must fail the gate rather than silently approve a page.
 */
import { readFileSync } from 'node:fs';

export const REQUIRED_FIELDS = ['path', 'reason', 'review_when', 'approved_by', 'approved_at'];

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function scalar(raw, where) {
  const value = raw.trim();
  if (value === '') throw new Error(`${where}: empty value`);
  if (value.startsWith('"')) {
    if (!value.endsWith('"') || value.length < 2)
      throw new Error(`${where}: unterminated quoted value`);
    return value.slice(1, -1);
  }
  if (value.startsWith("'")) {
    if (!value.endsWith("'") || value.length < 2)
      throw new Error(`${where}: unterminated quoted value`);
    return value.slice(1, -1);
  }
  if (value.includes(' #')) throw new Error(`${where}: comment after an unquoted value`);
  return value;
}

/* Reads the one shape the file uses: a top-level "exceptions:" key and a list of
 * "- field: value" entries. Anything else is an error, never a guess. */
export function parseIndexabilityExceptions(text) {
  const exceptions = [];
  let inList = false;
  let current = null;
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const where = `line ${i + 1}`;
    if (line.trim() === '' || line.trim().startsWith('#')) continue;
    if (/^exceptions:\s*$/.test(line)) {
      if (inList) throw new Error(`${where}: duplicate "exceptions:" key`);
      inList = true;
      continue;
    }
    if (!inList) throw new Error(`${where}: expected "exceptions:" before any entry`);
    const item = line.match(/^ {2}- (\w+):(.*)$/);
    if (item) {
      if (item[1] !== 'path') throw new Error(`${where}: an entry must start with "- path:"`);
      if (current) exceptions.push(current);
      current = { path: scalar(item[2], where) };
      continue;
    }
    const field = line.match(/^ {4}(\w+):(.*)$/);
    if (field && current) {
      if (field[1] in current) throw new Error(`${where}: duplicate field "${field[1]}"`);
      current[field[1]] = scalar(field[2], where);
      continue;
    }
    throw new Error(`${where}: unrecognised line ${JSON.stringify(line)}`);
  }
  if (current) exceptions.push(current);
  if (!inList) throw new Error('no "exceptions:" key');
  return validateIndexabilityExceptions(exceptions);
}

export function validateIndexabilityExceptions(exceptions) {
  const seen = new Set();
  for (const entry of exceptions) {
    for (const field of REQUIRED_FIELDS) {
      if (typeof entry[field] !== 'string' || entry[field].trim() === '') {
        throw new Error(
          `exception ${entry.path ?? '(no path)'}: missing required field "${field}"`,
        );
      }
    }
    for (const field of Object.keys(entry)) {
      if (!REQUIRED_FIELDS.includes(field)) {
        throw new Error(`exception ${entry.path}: unknown field "${field}"`);
      }
    }
    if (!entry.path.startsWith('/'))
      throw new Error(`exception ${entry.path}: path must start with "/"`);
    if (!DATE.test(entry.approved_at)) {
      throw new Error(
        `exception ${entry.path}: approved_at must be YYYY-MM-DD, got ${JSON.stringify(entry.approved_at)}`,
      );
    }
    if (seen.has(entry.path)) throw new Error(`exception ${entry.path}: listed twice`);
    seen.add(entry.path);
  }
  return exceptions;
}

export function loadIndexabilityExceptions(file) {
  const text = readFileSync(file, 'utf8');
  const exceptions = parseIndexabilityExceptions(text);
  return new Map(exceptions.map((e) => [e.path, e]));
}

/* The three outcomes the gate must tell apart.
 *   crawlable          is-crawlable audit score per reading (1 indexable, 0 noindex)
 *   otherSeoFailures   ids of any other SEO audit below 1 in any reading
 */
export function judgeIndexability({ path, crawlable, otherSeoFailures = [], exceptions }) {
  const exception = exceptions.get(path);
  const readings = crawlable.filter((s) => s !== null && s !== undefined);
  if (readings.length === 0) {
    return {
      pass: false,
      excepted: false,
      message: `${path}: no is-crawlable reading, so indexability cannot be judged`,
    };
  }
  const allNoindex = readings.every((s) => s === 0);
  const allIndexable = readings.every((s) => s !== 0);
  if (exception) {
    if (!allNoindex) {
      return {
        pass: false,
        excepted: false,
        message: `${path}: stale exception - the page is indexable, so its approved noindex exception must be removed`,
      };
    }
    if (otherSeoFailures.length > 0) {
      return {
        pass: false,
        excepted: false,
        message: `${path}: the exception covers is-crawlable only, but these SEO audits are also below 1: ${otherSeoFailures.join(', ')}`,
      };
    }
    return {
      pass: true,
      excepted: true,
      message: `${path}: noindex approved by ${exception.approved_by} on ${exception.approved_at}; review when ${exception.review_when}`,
    };
  }
  if (allNoindex) {
    return {
      pass: false,
      excepted: false,
      message: `${path}: the page is noindex with no approved exception in .gate-config/indexability-exceptions.yaml`,
    };
  }
  if (!allIndexable) {
    return {
      pass: false,
      excepted: false,
      message: `${path}: indexability changed between readings`,
    };
  }
  return { pass: true, excepted: false, message: `${path}: indexable` };
}
