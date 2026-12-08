/**
 * Phase K event vocabulary.
 *
 * This file is the whole contract between the browser collector
 * (apps/web/src/lib/analytics.ts), the ingest route, the database table
 * (migration 0017) and the report. An event that is not named here cannot be
 * stored, and a property that is not listed for that event is rejected instead
 * of being dropped quietly: a silent drop is how a free-text field ends up in an
 * analytics table six months later.
 *
 * Rules for anything added here (docs/analytics/EVENT-CATALOG.md):
 *   - no free text: counts, buckets, booleans, and ids from our own catalogue only;
 *   - no identifiers of a person: no email, no name, no phone, no user id;
 *   - `slug` values come from a closed list the caller owns (a make, a facet name),
 *     never from something a visitor typed.
 */

export const EVENT_NAMES = [
  'catalog_view',
  'search_performed',
  'filter_applied',
  'vehicle_view',
  'compare_started',
  'garage_save',
  'studio_start',
  'design_created',
  'share_created',
  'auth_event',
] as const;

export type EventName = (typeof EVENT_NAMES)[number];

export type PropRule =
  | { kind: 'uuid'; required: boolean }
  | { kind: 'int'; min: number; max: number; required: boolean }
  | { kind: 'bool'; required: boolean }
  | { kind: 'enum'; values: readonly string[]; required: boolean }
  | { kind: 'slug'; maxLength: number; required: boolean };

/** The closed set of properties each event may carry. Nothing else is accepted. */
export const EVENT_PROPS: Record<EventName, Record<string, PropRule>> = {
  // A catalogue page was rendered. How many cards the visitor saw, nothing about who.
  catalog_view: {
    result_count: { kind: 'int', min: 0, max: 100000, required: true },
    filtered: { kind: 'bool', required: false },
  },
  // A search was executed. The query itself is never sent: only how long it was and
  // how many results it produced, which is all the report needs.
  search_performed: {
    query_length: { kind: 'int', min: 0, max: 200, required: true },
    result_count: { kind: 'int', min: 0, max: 100000, required: true },
    surface: { kind: 'enum', values: ['header', 'catalogue'], required: true },
  },
  // A filter was applied. `value` is a catalogue slug (bmw, 2024, coupe), never typed text.
  filter_applied: {
    filter: {
      kind: 'enum',
      values: ['make', 'year', 'body_style', 'price', 'level'],
      required: true,
    },
    value: { kind: 'slug', maxLength: 24, required: true },
  },
  // A vehicle page was opened. The id is a row id from our own catalogue.
  vehicle_view: {
    vehicle_id: { kind: 'uuid', required: true },
  },
  // A comparison was opened. `vehicle_id` is present when the comparison is about one
  // vehicle against another; it is absent for two saved builds.
  compare_started: {
    surface: { kind: 'enum', values: ['studio_compare', 'car_page'], required: true },
    vehicle_count: { kind: 'int', min: 2, max: 10, required: true },
    vehicle_id: { kind: 'uuid', required: false },
  },
  // A vehicle was added to or removed from the garage.
  garage_save: {
    vehicle_id: { kind: 'uuid', required: true },
    action: { kind: 'enum', values: ['add', 'remove'], required: true },
  },
  // The studio viewer was activated (the heavy 3D chunk started loading).
  studio_start: {
    webgl: { kind: 'bool', required: true },
    vehicle_id: { kind: 'uuid', required: false },
  },
  // A design was created from the studio. `slots_changed` is a count, not the design.
  design_created: {
    vehicle_id: { kind: 'uuid', required: true },
    slots_changed: { kind: 'int', min: 0, max: 500, required: true },
  },
  // A share link or a design was shared. Which surface, and which channel from a
  // closed list; never the link itself, which can carry a build id.
  share_created: {
    surface: { kind: 'enum', values: ['studio', 'build', 'vehicle'], required: true },
    channel: {
      kind: 'enum',
      values: ['copy_link', 'whatsapp', 'x', 'facebook', 'other'],
      required: true,
    },
  },
  // Registration and sign-in. Never the email, never the account id, never why it failed.
  auth_event: {
    action: { kind: 'enum', values: ['register', 'login'], required: true },
    result: { kind: 'enum', values: ['success', 'failure'], required: true },
  },
};

/** Guard rails the ingest route applies to every event, on top of the per-event rules. */
export const LIMITS = {
  maxBatch: 20,
  maxProps: 8,
  maxPropTextLength: 64,
  maxSessionIdLength: 64,
  maxRouteLength: 64,
} as const;

export type EventProps = Record<string, string | number | boolean>;

export type PropProblem = { key: string; reason: string };

export type ValidatedProps =
  { ok: true; props: EventProps } | { ok: false; problems: PropProblem[] };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG_RE = /^[a-z0-9][a-z0-9._-]*$/;

/**
 * Validates props against the closed set for `name` and returns only the allowed
 * keys with their values coerced to the declared type. Unknown keys are reported,
 * not dropped: the caller rejects the whole batch.
 */
export function validateProps(name: EventName, raw: unknown): ValidatedProps {
  const spec = EVENT_PROPS[name];
  const input = (raw ?? {}) as Record<string, unknown>;
  if (typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, problems: [{ key: '*', reason: 'props must be an object' }] };
  }
  const keys = Object.keys(input);
  const problems: PropProblem[] = [];
  if (keys.length > LIMITS.maxProps) {
    problems.push({ key: '*', reason: `at most ${LIMITS.maxProps} properties are accepted` });
  }
  for (const key of keys) {
    if (!Object.prototype.hasOwnProperty.call(spec, key)) {
      problems.push({ key: key.slice(0, 32), reason: 'not an allowed property for this event' });
    }
  }
  const props: EventProps = {};
  for (const [key, rule] of Object.entries(spec)) {
    const value = input[key];
    if (value === undefined || value === null) {
      if (rule.required) problems.push({ key, reason: 'required' });
      continue;
    }
    switch (rule.kind) {
      case 'uuid':
        if (typeof value !== 'string' || !UUID_RE.test(value)) {
          problems.push({ key, reason: 'must be a uuid' });
        } else props[key] = value.toLowerCase();
        break;
      case 'int':
        if (
          typeof value !== 'number' ||
          !Number.isInteger(value) ||
          value < rule.min ||
          value > rule.max
        ) {
          problems.push({ key, reason: `must be an integer between ${rule.min} and ${rule.max}` });
        } else props[key] = value;
        break;
      case 'bool':
        if (typeof value !== 'boolean') problems.push({ key, reason: 'must be a boolean' });
        else props[key] = value;
        break;
      case 'enum':
        if (typeof value !== 'string' || !rule.values.includes(value)) {
          problems.push({ key, reason: `must be one of ${rule.values.join(', ')}` });
        } else props[key] = value;
        break;
      case 'slug':
        if (typeof value !== 'string' || value.length > rule.maxLength || !SLUG_RE.test(value)) {
          problems.push({ key, reason: 'must be a catalogue slug' });
        } else props[key] = value;
        break;
    }
  }
  if (problems.length > 0) return { ok: false, problems };
  return { ok: true, props };
}

/** Path template shape: '/cars/[id]', '/studio'. Never a query string, never a full URL. */
export const ROUTE_RE = /^\/[A-Za-z0-9[\]/_-]*$/;
