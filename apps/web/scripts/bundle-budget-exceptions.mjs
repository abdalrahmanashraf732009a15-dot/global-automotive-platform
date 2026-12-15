/* Approved bundle-budget exceptions, and the rule that applies them.
 *
 * The gate fails a route whose first-load JS has grown past its baseline. Some
 * growth is a decision that has already been made, and .gate-config/
 * bundle-budget-exceptions.yaml records it with the number it accepts. This
 * module reads that file and decides, per measured route, whether the size is
 * within the baseline, within an approved limit, or a breach.
 *
 * The reader is deliberately strict: a typo in the file must fail the gate
 * rather than quietly accept a route.
 */
import { readFileSync } from 'node:fs';

export const REQUIRED_FIELDS = [
  'route',
  'limit',
  'reason',
  'review_when',
  'approved_by',
  'approved_at',
];

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function scalar(raw, where) {
  const value = raw.trim();
  if (value === '') throw new Error(`${where}: empty value`);
  if (value.startsWith('"') || value.startsWith("'")) {
    const quote = value[0];
    if (!value.endsWith(quote) || value.length < 2)
      throw new Error(`${where}: unterminated quoted value`);
    return value.slice(1, -1);
  }
  if (value.includes(' #')) throw new Error(`${where}: comment after an unquoted value`);
  return value;
}

export function parseBundleBudgetExceptions(text) {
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
      if (item[1] !== 'route') throw new Error(`${where}: an entry must start with "- route:"`);
      if (current) exceptions.push(current);
      current = { route: scalar(item[2], where) };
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
  return validateBundleBudgetExceptions(exceptions);
}

export function validateBundleBudgetExceptions(exceptions) {
  const seen = new Set();
  for (const entry of exceptions) {
    for (const field of REQUIRED_FIELDS) {
      if (typeof entry[field] !== 'string' || entry[field].trim() === '') {
        throw new Error(
          `exception ${entry.route ?? '(no route)'}: missing required field "${field}"`,
        );
      }
    }
    for (const field of Object.keys(entry)) {
      if (!REQUIRED_FIELDS.includes(field))
        throw new Error(`exception ${entry.route}: unknown field "${field}"`);
    }
    const limit = Number(entry.limit);
    if (!Number.isFinite(limit) || limit <= 0) {
      throw new Error(
        `exception ${entry.route}: limit must be a positive number of kB, got ${JSON.stringify(entry.limit)}`,
      );
    }
    if (!DATE.test(entry.approved_at)) {
      throw new Error(
        `exception ${entry.route}: approved_at must be YYYY-MM-DD, got ${JSON.stringify(entry.approved_at)}`,
      );
    }
    if (seen.has(entry.route)) throw new Error(`exception ${entry.route}: listed twice`);
    seen.add(entry.route);
  }
  return exceptions;
}

export function loadBundleBudgetExceptions(file) {
  const exceptions = parseBundleBudgetExceptions(readFileSync(file, 'utf8'));
  return new Map(exceptions.map((e) => [e.route, { ...e, limit: Number(e.limit) }]));
}

/* The verdict for one measured route.
 *   baseline   the route's baseline in kB, or undefined when it has none
 *   allowance  the shared allowanceKb the budget grants every route
 *   exceptions route -> { limit, ... }
 */
export function judgeRoute({ route, kb, baseline, allowance = 0, exceptions }) {
  const exception = exceptions.get(route);
  if (typeof baseline !== 'number') {
    return {
      pass: false,
      limit: null,
      message: `${route} (${kb} kB) has no baseline in bundle-budget.json; add one deliberately`,
    };
  }
  if (exception) {
    const ok = kb <= exception.limit;
    return {
      pass: ok,
      limit: exception.limit,
      excepted: true,
      message: ok
        ? `${route} ${kb} kB within the approved ${exception.limit} kB (${exception.approved_by} ${exception.approved_at}; review when ${exception.review_when})`
        : `${route} ${kb} kB > the approved ${exception.limit} kB limit`,
    };
  }
  const limit = baseline + allowance;
  const ok = kb <= limit;
  return {
    pass: ok,
    limit,
    message: ok
      ? `${route} ${kb} kB within ${limit} kB`
      : `${route} ${kb} kB > ${limit} kB (baseline ${baseline} + ${allowance})`,
  };
}
