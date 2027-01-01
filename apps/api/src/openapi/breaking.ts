import type { OpenAPIObject } from '@nestjs/swagger';

/**
 * WP39: what changed between two versions of the contract, and which of those changes a client
 * can feel. `check-openapi-breaking.ts` refuses a breaking change that ships without a version
 * bump; the rules it applies are the ones listed in README ("The API contract").
 *
 * What this compares, and nothing else: paths, operations, authentication, parameters, request
 * bodies and response schemas (fields, types, required lists, enums, array items), following
 * local `$ref`s. Unions (`oneOf` / `anyOf`) are compared as whole nodes, so a change inside one
 * branch is reported as a change of the union rather than of the branch.
 */

type JsonObject = Record<string, unknown>;

export interface ContractDiff {
  /** Client-visible breaks, each naming where it happened. */
  breaking: string[];
  /** New paths and operations. Additive, so they need no version bump. */
  additive: string[];
  versionChanged: boolean;
  versionMajorBumped: boolean;
}

const METHODS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options'] as const;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A schema, or the schema a local `$ref` points at. Null when there is no schema at all. */
function resolveRef(doc: OpenAPIObject, node: unknown, depth = 0): JsonObject | null {
  if (!isObject(node)) return null;
  const ref = node.$ref;
  if (typeof ref === 'string' && ref.startsWith('#/') && depth < 8) {
    const target = ref
      .slice(2)
      .split('/')
      .map((part) => part.replace(/~1/g, '/').replace(/~0/g, '~'))
      .reduce<unknown>((acc, part) => (isObject(acc) ? acc[part] : undefined), doc as unknown);
    const resolved = resolveRef(doc, target, depth + 1);
    if (!resolved) return null;
    // Sibling keys next to $ref override the target (OpenAPI 3.1 semantics).
    const siblings = { ...node };
    delete siblings.$ref;
    return Object.keys(siblings).length > 0 ? { ...resolved, ...siblings } : resolved;
  }
  return node;
}

function resolveSchema(doc: OpenAPIObject, node: unknown): JsonObject | null {
  return resolveRef(doc, node);
}

/** Canonical JSON with sorted keys and local $refs resolved, for whole-node comparison. */
function canonical(doc: OpenAPIObject, node: unknown, depth = 0): string {
  if (depth > 16) return '"<too-deep>"';
  const resolved = isObject(node) ? (resolveRef(doc, node) ?? node) : node;
  if (Array.isArray(resolved)) {
    return `[${resolved.map((entry) => canonical(doc, entry, depth + 1)).join(',')}]`;
  }
  if (isObject(resolved)) {
    const entries = Object.keys(resolved)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonical(doc, resolved[key], depth + 1)}`);
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(resolved) ?? 'null';
}

/**
 * The set of types a node allows. `type` is a string in 3.0 and a string or a list of strings in
 * 3.1, and 3.0 says "or null" with `nullable: true`: counting that as the `null` type is what
 * lets a 3.0 document be compared with the 3.1 one that replaces it without calling every
 * nullable field a type change.
 */
function typeSet(node: JsonObject): string[] {
  const type = node.type;
  const raw =
    typeof type === 'string'
      ? [type]
      : Array.isArray(type)
        ? type.filter((entry): entry is string => typeof entry === 'string')
        : [];
  const set = new Set(raw);
  if (node.nullable === true) set.add('null');
  return [...set].sort();
}

function parameterMap(
  doc: OpenAPIObject,
  pathParameters: unknown,
  operationParameters: unknown,
): Map<string, JsonObject> {
  const map = new Map<string, JsonObject>();
  // Path-item parameters apply to every operation; an operation parameter with
  // the same (in, name) overrides the shared one. $ref parameters resolve
  // against components, so a shared parameter cannot hide its required flag.
  for (const parameters of [pathParameters, operationParameters]) {
    if (!Array.isArray(parameters)) continue;
    for (const parameter of parameters) {
      const resolved = resolveRef(doc, parameter);
      if (resolved && typeof resolved.name === 'string' && typeof resolved.in === 'string')
        map.set(`${resolved.in}:${resolved.name}`, resolved);
    }
  }
  return map;
}

function compareContent(
  before: unknown,
  after: unknown,
  where: string,
  mode: 'request' | 'response',
  prevDoc: OpenAPIObject,
  nextDoc: OpenAPIObject,
  out: string[],
): void {
  /* Every media type is contract, not just JSON: upload (multipart) and
     photo (image/*) bodies break clients exactly like a JSON field does. */
  const beforeMedia = isObject(before) ? before : {};
  const afterMedia = isObject(after) ? after : {};
  for (const mediaType of Object.keys(beforeMedia).sort()) {
    const beforeEntry = beforeMedia[mediaType];
    const afterEntry = afterMedia[mediaType];
    if (isObject(beforeEntry) && !isObject(afterEntry)) {
      out.push(`${where}: ${mediaType} removed`);
      continue;
    }
    if (!isObject(beforeEntry) || !isObject(afterEntry)) continue;
    compareSchema(
      beforeEntry.schema,
      afterEntry.schema,
      `${where} ${mediaType}`,
      mode,
      prevDoc,
      nextDoc,
      out,
      0,
    );
  }
}

function compareSchema(
  beforeRaw: unknown,
  afterRaw: unknown,
  where: string,
  mode: 'request' | 'response',
  prevDoc: OpenAPIObject,
  nextDoc: OpenAPIObject,
  out: string[],
  depth: number,
): void {
  if (depth > 12) {
    out.push(
      `${where}: schema nested deeper than the comparison limit; refusing to pass it unseen`,
    );
    return;
  }
  const beforeResolved = resolveSchema(prevDoc, beforeRaw);
  const afterResolved = resolveSchema(nextDoc, afterRaw);
  if (!beforeResolved && !afterResolved) return;
  if (beforeResolved && !afterResolved) {
    out.push(`${where}: schema removed`);
    return;
  }
  /* No schema is the unconstrained schema {}: adding a restrictive schema
     where none existed narrows a request (or changes a response promise)
     and must be compared, not skipped. */
  const before = beforeResolved ?? {};
  const after = afterResolved ?? {};

  const beforeTypes = typeSet(before);
  const afterTypes = typeSet(after);
  if (beforeTypes.length > 0 && afterTypes.length === 0) {
    out.push(`${where}: type ${beforeTypes.join('|')} removed`);
  } else if (beforeTypes.length > 0 && beforeTypes.join('|') !== afterTypes.join('|')) {
    out.push(`${where}: type ${beforeTypes.join('|')} -> ${afterTypes.join('|')}`);
  }

  // Format and validation constraints are part of the contract a client codes
  // against: narrowing what a request accepts, or changing what a response
  // promises, breaks clients even when the type name is unchanged.
  if (before.format !== after.format && (before.format !== undefined || mode === 'request')) {
    out.push(
      `${where}: format ${JSON.stringify(before.format ?? null)} -> ${JSON.stringify(after.format ?? null)}`,
    );
  }
  const CONSTRAINTS = [
    'maxLength',
    'minLength',
    'minimum',
    'maximum',
    'exclusiveMinimum',
    'exclusiveMaximum',
    'pattern',
    'minItems',
    'maxItems',
    'minProperties',
    'maxProperties',
    'multipleOf',
  ] as const;
  for (const key of CONSTRAINTS) {
    if (before[key] === after[key]) continue;
    if (before[key] === undefined && mode === 'response') continue;
    out.push(
      `${where}: constraint ${key} ${JSON.stringify(before[key] ?? null)} -> ${JSON.stringify(after[key] ?? null)}`,
    );
  }
  if (isObject(before.additionalProperties) || isObject(after.additionalProperties)) {
    compareSchema(
      isObject(before.additionalProperties) ? before.additionalProperties : {},
      isObject(after.additionalProperties) ? after.additionalProperties : {},
      `${where}.additionalProperties`,
      mode,
      prevDoc,
      nextDoc,
      out,
      depth + 1,
    );
    if (mode === 'request' && after.additionalProperties === false)
      out.push(`${where}: additionalProperties now false`);
    if (mode === 'response' && before.additionalProperties === false)
      out.push(`${where}: additionalProperties no longer false`);
  } else if (before.additionalProperties !== after.additionalProperties) {
    const tightenedForRequest = mode === 'request' && after.additionalProperties === false;
    const loosenedForResponse = mode === 'response' && before.additionalProperties === false;
    if (tightenedForRequest || loosenedForResponse) {
      out.push(
        `${where}: additionalProperties ${JSON.stringify(before.additionalProperties ?? null)} -> ${JSON.stringify(after.additionalProperties ?? null)}`,
      );
    }
  }
  // Unions and negation are compared as whole resolved nodes: removing a
  // oneOf variant or swapping a branch is a contract change, not a detail.
  for (const key of ['oneOf', 'anyOf', 'allOf', 'not'] as const) {
    if (before[key] === undefined && after[key] === undefined) continue;
    if (canonical(prevDoc, before[key]) !== canonical(nextDoc, after[key])) {
      out.push(`${where}: ${key} changed`);
    }
  }

  if (mode === 'response') {
    const beforeEnum = Array.isArray(before.enum) ? before.enum : null;
    const afterEnum = Array.isArray(after.enum) ? after.enum : null;
    if (beforeEnum && afterEnum) {
      for (const value of afterEnum) {
        if (!beforeEnum.some((candidate) => JSON.stringify(candidate) === JSON.stringify(value))) {
          out.push(`${where}: response enum now includes ${JSON.stringify(value)}`);
        }
      }
      for (const value of beforeEnum) {
        if (!afterEnum.some((candidate) => JSON.stringify(candidate) === JSON.stringify(value))) {
          out.push(`${where}: response enum no longer includes ${JSON.stringify(value)}`);
        }
      }
    } else if (beforeEnum && !afterEnum) {
      out.push(`${where}: response enum removed`);
    }
  }
  if (mode === 'response') {
    const wasRequired = new Set(Array.isArray(before.required) ? before.required : []);
    const nowRequired = new Set(Array.isArray(after.required) ? after.required : []);
    for (const field of wasRequired) {
      if (!nowRequired.has(field))
        out.push(`${where}: field ${String(field)} is no longer guaranteed in the response`);
    }
  }
  // A request is the half where narrowing hurts: the client is the one sending the values.
  if (mode === 'request') {
    const beforeEnum = Array.isArray(before.enum) ? before.enum : null;
    const afterEnum = Array.isArray(after.enum) ? after.enum : null;
    if (beforeEnum && afterEnum) {
      for (const value of beforeEnum) {
        if (!afterEnum.some((candidate) => JSON.stringify(candidate) === JSON.stringify(value))) {
          out.push(`${where}: no longer accepts ${JSON.stringify(value)}`);
        }
      }
    } else if (!beforeEnum && afterEnum) {
      out.push(`${where}: request enum added, narrowing accepted values`);
    }
    const wasRequired = new Set(Array.isArray(before.required) ? before.required : []);
    const nowRequired = Array.isArray(after.required) ? after.required : [];
    for (const field of nowRequired) {
      if (!wasRequired.has(field)) out.push(`${where}: field ${String(field)} is now required`);
    }
  }

  const beforeProps = isObject(before.properties) ? before.properties : {};
  const afterProps = isObject(after.properties) ? after.properties : {};
  for (const field of Object.keys(beforeProps).sort()) {
    if (!(field in afterProps)) {
      out.push(`${where}: field ${field} removed`);
      continue;
    }
    compareSchema(
      beforeProps[field],
      afterProps[field],
      `${where}.${field}`,
      mode,
      prevDoc,
      nextDoc,
      out,
      depth + 1,
    );
  }
  if (before.items !== undefined || after.items !== undefined) {
    compareSchema(before.items, after.items, `${where}[]`, mode, prevDoc, nextDoc, out, depth + 1);
  }
}

/** Security requirements the next contract demands that the previous did not. */
function securityAlternatives(
  security: unknown,
  doc: OpenAPIObject,
): { optional: boolean; requirements: Set<string> } {
  const entries = Array.isArray(security) ? security : [];
  return {
    // No security array, an empty array, or a {} alternative all mean the
    // operation can be called without authentication.
    optional: entries.length === 0 || entries.some((entry) => canonical(doc, entry) === '{}'),
    requirements: new Set(
      entries.map((entry) => canonical(doc, entry)).filter((entry) => entry !== '{}'),
    ),
  };
}

function newSecurityRequirements(
  before: unknown,
  after: unknown,
  prevDoc: OpenAPIObject,
  nextDoc: OpenAPIObject,
): string[] {
  const beforeAlt = securityAlternatives(before, prevDoc);
  const afterAlt = securityAlternatives(after, nextDoc);
  const added = [...afterAlt.requirements].filter((entry) => !beforeAlt.requirements.has(entry));
  // Removing the unauthenticated alternative makes auth mandatory even when
  // every remaining requirement already existed.
  if (beforeAlt.optional && !afterAlt.optional && afterAlt.requirements.size > 0)
    added.push('<authentication-now-mandatory>');
  return added;
}

function effectiveSecurity(operation: JsonObject, doc: OpenAPIObject): unknown {
  return operation.security === undefined ? doc.security : operation.security;
}

/** Effective serialization, with OpenAPI defaults filled in so spelling a default is no break. */
function parameterSerialization(parameter: JsonObject): string {
  const style =
    typeof parameter.style === 'string'
      ? parameter.style
      : parameter.in === 'query' || parameter.in === 'cookie'
        ? 'form'
        : 'simple';
  const explode = typeof parameter.explode === 'boolean' ? parameter.explode : style === 'form';
  const allowReserved = parameter.allowReserved === true;
  return `${style}|${explode}|${allowReserved}`;
}

function compareOperation(
  before: JsonObject,
  after: JsonObject,
  label: string,
  prevDoc: OpenAPIObject,
  nextDoc: OpenAPIObject,
  out: string[],
  beforePathParameters?: unknown,
  afterPathParameters?: unknown,
): void {
  if (
    newSecurityRequirements(
      effectiveSecurity(before, prevDoc),
      effectiveSecurity(after, nextDoc),
      prevDoc,
      nextDoc,
    ).length > 0
  ) {
    out.push(`${label}: now requires authentication`);
  }

  const beforeParams = parameterMap(prevDoc, beforePathParameters, before.parameters);
  const afterParams = parameterMap(nextDoc, afterPathParameters, after.parameters);
  for (const [key, parameter] of beforeParams) {
    const now = afterParams.get(key);
    if (!now) {
      out.push(`${label}: parameter ${key} removed`);
      continue;
    }
    if (parameter.required !== true && now.required === true) {
      out.push(`${label}: parameter ${key} is now required`);
    }
    if (parameterSerialization(parameter) !== parameterSerialization(now)) {
      out.push(`${label}: parameter ${key} serialization changed`);
    }
    if (canonical(prevDoc, parameter.content ?? null) !== canonical(nextDoc, now.content ?? null)) {
      out.push(`${label}: parameter ${key} content changed`);
    }
    compareSchema(
      parameter.schema,
      now.schema,
      `${label} parameter ${key}`,
      'request',
      prevDoc,
      nextDoc,
      out,
      0,
    );
  }

  for (const [key, parameter] of afterParams) {
    if (!beforeParams.has(key) && parameter.required === true) {
      out.push(`${label}: parameter ${key} is now required`);
    }
  }
  const beforeBody = resolveRef(prevDoc, before.requestBody);
  const afterBody = resolveRef(nextDoc, after.requestBody);
  if (beforeBody && !afterBody) out.push(`${label}: request body removed`);
  if (beforeBody && afterBody) {
    if (beforeBody.required !== true && afterBody.required === true) {
      out.push(`${label}: request body is now required`);
    }
    compareContent(
      beforeBody.content,
      afterBody.content,
      `${label} request`,
      'request',
      prevDoc,
      nextDoc,
      out,
    );
  }
  if (!beforeBody && afterBody && afterBody.required === true) {
    out.push(`${label}: request body is now required`);
  }

  const beforeResponses = isObject(before.responses) ? before.responses : {};
  const afterResponses = isObject(after.responses) ? after.responses : {};
  for (const status of Object.keys(beforeResponses).sort()) {
    const was = resolveRef(prevDoc, beforeResponses[status]);
    const now = resolveRef(nextDoc, afterResponses[status]);
    if (!now) {
      out.push(`${label}: response ${status} removed`);
      continue;
    }
    if (!was) continue;
    compareContent(
      was.content,
      now.content,
      `${label} response ${status}`,
      'response',
      prevDoc,
      nextDoc,
      out,
    );
  }
}

function versionOf(doc: OpenAPIObject): string {
  const info = doc.info as { version?: string } | undefined;
  return info?.version ?? '';
}

/** Everything a client can feel between two versions of the same contract. */
export function diffContracts(previous: OpenAPIObject, next: OpenAPIObject): ContractDiff {
  const breaking: string[] = [];
  const additive: string[] = [];
  const prevPaths = isObject(previous.paths) ? previous.paths : {};
  const nextPaths = isObject(next.paths) ? next.paths : {};

  for (const path of Object.keys(prevPaths).sort()) {
    const beforePath = prevPaths[path];
    if (!isObject(beforePath)) continue;
    const afterPath = nextPaths[path];
    if (!isObject(afterPath)) {
      breaking.push(`removed path ${path}`);
      continue;
    }
    for (const method of METHODS) {
      const before = beforePath[method];
      if (!isObject(before)) continue;
      const after = afterPath[method];
      const label = `${method.toUpperCase()} ${path}`;
      if (!isObject(after)) {
        breaking.push(`removed operation ${label}`);
        continue;
      }
      compareOperation(
        before,
        after,
        label,
        previous,
        next,
        breaking,
        beforePath.parameters,
        afterPath.parameters,
      );
    }
  }

  for (const path of Object.keys(nextPaths).sort()) {
    const beforePath = nextPaths[path];
    if (!isObject(beforePath)) continue;
    const afterPath = prevPaths[path];
    if (!isObject(afterPath)) {
      additive.push(`added path ${path}`);
      continue;
    }
    for (const method of METHODS) {
      if (!isObject(beforePath[method])) continue;
      if (isObject(afterPath[method])) continue;
      additive.push(`added operation ${method.toUpperCase()} ${path}`);
    }
  }

  // A document-level security requirement applies to every operation that does
  // not override it; adding one is adding authentication to those operations.
  if (newSecurityRequirements(previous.security, next.security, previous, next).length > 0) {
    let inherits = false;
    for (const pathItem of Object.values(nextPaths)) {
      if (!isObject(pathItem)) continue;
      for (const method of METHODS) {
        const operation = pathItem[method];
        if (isObject(operation) && operation.security === undefined) inherits = true;
      }
    }
    if (inherits) breaking.push('global: now requires authentication');
  }

  // A scheme definition is part of authentication: bearer -> apiKey under the
  // same requirement name breaks every client holding the old credential,
  // even though the requirement objects compare equal.
  const schemesOf = (doc: OpenAPIObject): JsonObject => {
    const components = isObject(doc.components) ? doc.components : {};
    return isObject(components.securitySchemes) ? components.securitySchemes : {};
  };
  const beforeSchemes = schemesOf(previous);
  const afterSchemes = schemesOf(next);
  for (const name of Object.keys(beforeSchemes).sort()) {
    if (!(name in afterSchemes)) {
      breaking.push(`security scheme ${name} removed`);
    } else if (canonical(previous, beforeSchemes[name]) !== canonical(next, afterSchemes[name])) {
      breaking.push(`security scheme ${name} changed`);
    }
  }

  const major = (version: string) => {
    const match = /^(\d+)\./.exec(version.trim());
    return match ? Number(match[1]) : null;
  };
  const beforeMajor = major(versionOf(previous));
  const afterMajor = major(versionOf(next));
  return {
    breaking,
    additive,
    versionChanged: versionOf(previous) !== versionOf(next),
    versionMajorBumped: beforeMajor !== null && afterMajor !== null && afterMajor > beforeMajor,
  };
}

/**
 * One-time accepted-breaking baseline. This is not a general allowlist and
 * must not grow into one: an entry accepts exactly one occurrence of one
 * exact breaking line, only when the comparison base is one of the exact
 * commits listed, and nothing else. A different line, a second occurrence,
 * or the same line against any other base still fails the gate without a
 * major version bump. Once the listed bases no longer surface the line
 * (the change is in the base), the entry is inert and should be deleted.
 */
export interface AcceptedBreakingBaselineEntry {
  /** Full SHAs of the only bases this acceptance applies to. */
  baseCommits: readonly string[];
  /** The exact breaking line `diffContracts` reports, matched verbatim. */
  breaking: string;
  /** Why this one break ships without a major bump, and who decided it. */
  reason: string;
}

export const ACCEPTED_BREAKING_BASELINE: readonly AcceptedBreakingBaselineEntry[] = [
  {
    /* The same single change surfaces against two bases before it merges:
       the push gate compares the previous head (bcd10369) and the PR/local
       gate compares the merge-base with main (5548aac). Both are listed so
       neither gate needs a broader rule; no other base is accepted. */
    baseCommits: [
      'bcd10369e15da6dbc88b7c624766a420081095da',
      '5548aac2820ec5a78d82dbf2f55aea2f0f91b1d8',
    ],
    breaking: 'GET /api/v1/users/me: response 404 removed',
    reason:
      'Reviewer decision recorded in 526986fe (2027-01-01): a suspended or deleted ' +
      'account behind a still-valid token is 401 USER_NOT_ACTIVE, not 404, so ' +
      'GET /api/v1/users/me documents no 404; API_VERSION stays 1.x (1.0.0, matching /api/v1).',
  },
  {
    /* Same rule as GET /users/me above, on its profile routes: the guard
       answers a suspended or deleted account 401 before the handler, so a
       documented 404 there is unreachable. Surfaces against main and
       against the previous head dc24fc8b. */
    baseCommits: [
      'dc24fc8bfea88be0133ecfb7d6218a955bae889e',
      '5548aac2820ec5a78d82dbf2f55aea2f0f91b1d8',
    ],
    breaking: 'GET /api/v1/users/me/profile: response 404 removed',
    reason:
      'Reviewer decision recorded in 526986fe (2027-01-01), applied to the profile ' +
      'routes: a suspended or deleted account behind a still-valid token is 401, not 404; the profile ' +
      'routes document no 404. API_VERSION stays 1.x.',
  },
  {
    baseCommits: [
      'dc24fc8bfea88be0133ecfb7d6218a955bae889e',
      '5548aac2820ec5a78d82dbf2f55aea2f0f91b1d8',
    ],
    breaking: 'PATCH /api/v1/users/me/profile: response 404 removed',
    reason:
      'Reviewer decision recorded in 526986fe (2027-01-01), applied to the profile ' +
      'routes: a suspended or deleted account behind a still-valid token is 401, not 404; the profile ' +
      'routes document no 404. API_VERSION stays 1.x.',
  },
  /* The remaining three intentional pre-launch contract corrections surface
     only against main (5548aac), the merge-base. Each is recorded once,
     verbatim, for that exact base only; API_VERSION stays 1.x. */
  {
    baseCommits: ['5548aac2820ec5a78d82dbf2f55aea2f0f91b1d8'],
    breaking:
      'PATCH /api/v1/admin/moderation/items/{type}/{id} response 200 application/json.status: response enum now includes "held"',
    reason:
      'Reviewer decision (2027-01-01): record the intentional pre-launch ' +
      'moderation held state in the one-time baseline; API_VERSION stays 1.x.',
  },
  {
    baseCommits: ['5548aac2820ec5a78d82dbf2f55aea2f0f91b1d8'],
    breaking: 'GET /api/v1/parts parameter query:skip: constraint maximum null -> 1000000',
    reason:
      'Reviewer decision (2027-01-01): record the intentional pre-launch ' +
      'pagination bound in the one-time baseline; API_VERSION stays 1.x.',
  },
  {
    baseCommits: ['5548aac2820ec5a78d82dbf2f55aea2f0f91b1d8'],
    breaking: 'GET /api/v1/vehicles parameter query:skip: constraint maximum null -> 1000000',
    reason:
      'Reviewer decision (2027-01-01): record the intentional pre-launch ' +
      'pagination bound in the one-time baseline; API_VERSION stays 1.x.',
  },
  /* The public offer detail never returned seller/review/spam internals;
     its documented row now says so (PublicOfferDetailRow), while the admin
     detail keeps the full row. One exact entry per line, previous head only. */
  {
    baseCommits: ['70678f83654eaa334f3737eeafdfa40b7f77361d'],
    breaking:
      'GET /api/v1/part-offers/{id} response 200 application/json.offer: field seller_id is no longer guaranteed in the response',
    reason:
      'Reviewer decision: public offer detail documents only the fields it returns; ' +
      'seller/review/spam internals stay admin-only. API_VERSION stays 1.x.',
  },
  {
    baseCommits: ['70678f83654eaa334f3737eeafdfa40b7f77361d'],
    breaking:
      'GET /api/v1/part-offers/{id} response 200 application/json.offer: field status is no longer guaranteed in the response',
    reason:
      'Reviewer decision: public offer detail documents only the fields it returns; ' +
      'seller/review/spam internals stay admin-only. API_VERSION stays 1.x.',
  },
  {
    baseCommits: ['70678f83654eaa334f3737eeafdfa40b7f77361d'],
    breaking:
      'GET /api/v1/part-offers/{id} response 200 application/json.offer: field stricter_review is no longer guaranteed in the response',
    reason:
      'Reviewer decision: public offer detail documents only the fields it returns; ' +
      'seller/review/spam internals stay admin-only. API_VERSION stays 1.x.',
  },
  {
    baseCommits: ['70678f83654eaa334f3737eeafdfa40b7f77361d'],
    breaking:
      'GET /api/v1/part-offers/{id} response 200 application/json.offer: field review_note is no longer guaranteed in the response',
    reason:
      'Reviewer decision: public offer detail documents only the fields it returns; ' +
      'seller/review/spam internals stay admin-only. API_VERSION stays 1.x.',
  },
  {
    baseCommits: ['70678f83654eaa334f3737eeafdfa40b7f77361d'],
    breaking:
      'GET /api/v1/part-offers/{id} response 200 application/json.offer: field reviewed_by is no longer guaranteed in the response',
    reason:
      'Reviewer decision: public offer detail documents only the fields it returns; ' +
      'seller/review/spam internals stay admin-only. API_VERSION stays 1.x.',
  },
  {
    baseCommits: ['70678f83654eaa334f3737eeafdfa40b7f77361d'],
    breaking:
      'GET /api/v1/part-offers/{id} response 200 application/json.offer: field reviewed_at is no longer guaranteed in the response',
    reason:
      'Reviewer decision: public offer detail documents only the fields it returns; ' +
      'seller/review/spam internals stay admin-only. API_VERSION stays 1.x.',
  },
  {
    baseCommits: ['70678f83654eaa334f3737eeafdfa40b7f77361d'],
    breaking:
      'GET /api/v1/part-offers/{id} response 200 application/json.offer: field sold_at is no longer guaranteed in the response',
    reason:
      'Reviewer decision: public offer detail documents only the fields it returns; ' +
      'seller/review/spam internals stay admin-only. API_VERSION stays 1.x.',
  },
  {
    baseCommits: ['70678f83654eaa334f3737eeafdfa40b7f77361d'],
    breaking:
      'GET /api/v1/part-offers/{id} response 200 application/json.offer: field created_at is no longer guaranteed in the response',
    reason:
      'Reviewer decision: public offer detail documents only the fields it returns; ' +
      'seller/review/spam internals stay admin-only. API_VERSION stays 1.x.',
  },
  {
    baseCommits: ['70678f83654eaa334f3737eeafdfa40b7f77361d'],
    breaking:
      'GET /api/v1/part-offers/{id} response 200 application/json.offer: field updated_at is no longer guaranteed in the response',
    reason:
      'Reviewer decision: public offer detail documents only the fields it returns; ' +
      'seller/review/spam internals stay admin-only. API_VERSION stays 1.x.',
  },
  {
    baseCommits: ['70678f83654eaa334f3737eeafdfa40b7f77361d'],
    breaking:
      'GET /api/v1/part-offers/{id} response 200 application/json.offer: field spam_score is no longer guaranteed in the response',
    reason:
      'Reviewer decision: public offer detail documents only the fields it returns; ' +
      'seller/review/spam internals stay admin-only. API_VERSION stays 1.x.',
  },
  {
    baseCommits: ['70678f83654eaa334f3737eeafdfa40b7f77361d'],
    breaking:
      'GET /api/v1/part-offers/{id} response 200 application/json.offer: field spam_reasons is no longer guaranteed in the response',
    reason:
      'Reviewer decision: public offer detail documents only the fields it returns; ' +
      'seller/review/spam internals stay admin-only. API_VERSION stays 1.x.',
  },
  {
    baseCommits: ['70678f83654eaa334f3737eeafdfa40b7f77361d'],
    breaking:
      'GET /api/v1/part-offers/{id} response 200 application/json.offer: field created_at removed',
    reason:
      'Reviewer decision: public offer detail documents only the fields it returns; ' +
      'seller/review/spam internals stay admin-only. API_VERSION stays 1.x.',
  },
  {
    baseCommits: ['70678f83654eaa334f3737eeafdfa40b7f77361d'],
    breaking:
      'GET /api/v1/part-offers/{id} response 200 application/json.offer: field dealer_id removed',
    reason:
      'Reviewer decision: public offer detail documents only the fields it returns; ' +
      'seller/review/spam internals stay admin-only. API_VERSION stays 1.x.',
  },
  {
    baseCommits: ['70678f83654eaa334f3737eeafdfa40b7f77361d'],
    breaking:
      'GET /api/v1/part-offers/{id} response 200 application/json.offer: field dealer_status removed',
    reason:
      'Reviewer decision: public offer detail documents only the fields it returns; ' +
      'seller/review/spam internals stay admin-only. API_VERSION stays 1.x.',
  },
  {
    baseCommits: ['70678f83654eaa334f3737eeafdfa40b7f77361d'],
    breaking:
      'GET /api/v1/part-offers/{id} response 200 application/json.offer: field review_note removed',
    reason:
      'Reviewer decision: public offer detail documents only the fields it returns; ' +
      'seller/review/spam internals stay admin-only. API_VERSION stays 1.x.',
  },
  {
    baseCommits: ['70678f83654eaa334f3737eeafdfa40b7f77361d'],
    breaking:
      'GET /api/v1/part-offers/{id} response 200 application/json.offer: field reviewed_at removed',
    reason:
      'Reviewer decision: public offer detail documents only the fields it returns; ' +
      'seller/review/spam internals stay admin-only. API_VERSION stays 1.x.',
  },
  {
    baseCommits: ['70678f83654eaa334f3737eeafdfa40b7f77361d'],
    breaking:
      'GET /api/v1/part-offers/{id} response 200 application/json.offer: field reviewed_by removed',
    reason:
      'Reviewer decision: public offer detail documents only the fields it returns; ' +
      'seller/review/spam internals stay admin-only. API_VERSION stays 1.x.',
  },
  {
    baseCommits: ['70678f83654eaa334f3737eeafdfa40b7f77361d'],
    breaking:
      'GET /api/v1/part-offers/{id} response 200 application/json.offer: field seller_id removed',
    reason:
      'Reviewer decision: public offer detail documents only the fields it returns; ' +
      'seller/review/spam internals stay admin-only. API_VERSION stays 1.x.',
  },
  {
    baseCommits: ['70678f83654eaa334f3737eeafdfa40b7f77361d'],
    breaking:
      'GET /api/v1/part-offers/{id} response 200 application/json.offer: field sold_at removed',
    reason:
      'Reviewer decision: public offer detail documents only the fields it returns; ' +
      'seller/review/spam internals stay admin-only. API_VERSION stays 1.x.',
  },
  {
    baseCommits: ['70678f83654eaa334f3737eeafdfa40b7f77361d'],
    breaking:
      'GET /api/v1/part-offers/{id} response 200 application/json.offer: field spam_reasons removed',
    reason:
      'Reviewer decision: public offer detail documents only the fields it returns; ' +
      'seller/review/spam internals stay admin-only. API_VERSION stays 1.x.',
  },
  {
    baseCommits: ['70678f83654eaa334f3737eeafdfa40b7f77361d'],
    breaking:
      'GET /api/v1/part-offers/{id} response 200 application/json.offer: field spam_score removed',
    reason:
      'Reviewer decision: public offer detail documents only the fields it returns; ' +
      'seller/review/spam internals stay admin-only. API_VERSION stays 1.x.',
  },
  {
    baseCommits: ['70678f83654eaa334f3737eeafdfa40b7f77361d'],
    breaking:
      'GET /api/v1/part-offers/{id} response 200 application/json.offer: field status removed',
    reason:
      'Reviewer decision: public offer detail documents only the fields it returns; ' +
      'seller/review/spam internals stay admin-only. API_VERSION stays 1.x.',
  },
  {
    baseCommits: ['70678f83654eaa334f3737eeafdfa40b7f77361d'],
    breaking:
      'GET /api/v1/part-offers/{id} response 200 application/json.offer: field stricter_review removed',
    reason:
      'Reviewer decision: public offer detail documents only the fields it returns; ' +
      'seller/review/spam internals stay admin-only. API_VERSION stays 1.x.',
  },
  {
    baseCommits: ['70678f83654eaa334f3737eeafdfa40b7f77361d'],
    breaking:
      'GET /api/v1/part-offers/{id} response 200 application/json.offer: field updated_at removed',
    reason:
      'Reviewer decision: public offer detail documents only the fields it returns; ' +
      'seller/review/spam internals stay admin-only. API_VERSION stays 1.x.',
  },
  /* Documented responses/fields the API never produced: unsubscribe
     always refuses 403 until a signed link exists, and the dealer page
     returns created_at, never a rating average. Previous head only. */
  {
    baseCommits: ['753746dad1f7598a43433d11ad04b323714477b1'],
    breaking: 'POST /api/v1/newsletter/unsubscribe: response 201 removed',
    reason:
      'Reviewer decision: the contract documents only what the API returns; ' +
      'no unreachable success or unreturned field stays documented. API_VERSION stays 1.x.',
  },
  {
    baseCommits: ['753746dad1f7598a43433d11ad04b323714477b1'],
    breaking:
      'GET /api/v1/part-dealers/{slug} response 200 application/json.dealer: field rating_avg is no longer guaranteed in the response',
    reason:
      'Reviewer decision: the contract documents only what the API returns; ' +
      'no unreachable success or unreturned field stays documented. API_VERSION stays 1.x.',
  },
  {
    baseCommits: ['753746dad1f7598a43433d11ad04b323714477b1'],
    breaking:
      'GET /api/v1/part-dealers/{slug} response 200 application/json.dealer: field rating_avg removed',
    reason:
      'Reviewer decision: the contract documents only what the API returns; ' +
      'no unreachable success or unreturned field stays documented. API_VERSION stays 1.x.',
  },
  /* An open report's resolution_reason is null; OpenAPI 3.1 needs null
     inside the enum, not only nullable. Previous head only. */
  {
    baseCommits: ['e46932f2938cff4a3615fc643e362bda894c9f61'],
    breaking:
      'GET /api/v1/admin/moderation/offer-reports response 200 application/json.items[].resolution_reason: response enum now includes null',
    reason:
      'Reviewer decision: the contract documents the null an open report returns. ' +
      'API_VERSION stays 1.x.',
  },
  {
    baseCommits: ['e46932f2938cff4a3615fc643e362bda894c9f61'],
    breaking:
      'GET /api/v1/admin/moderation/reports response 200 application/json.items[].resolution_reason: response enum now includes null',
    reason:
      'Reviewer decision: the contract documents the null an open report returns. ' +
      'API_VERSION stays 1.x.',
  },
  {
    baseCommits: ['3bea3f79874ac34603cae041c185fce332107f36'],
    breaking: 'GET /api/v1/vdv/configurations/{id}: response 403 removed',
    reason:
      'Reviewer decision: the status read has no roles guard and never answers 403; ' +
      'only the audit read does. API_VERSION stays 1.x.',
  },
];

/**
 * Split `breaking` into the lines the one-time baseline accepts for this
 * exact base commit and the lines that still count as breaking. Each entry
 * consumes at most one occurrence of its exact line.
 */
export function applyAcceptedBreakingBaseline(
  breaking: readonly string[],
  baseCommit: string,
  baseline: readonly AcceptedBreakingBaselineEntry[] = ACCEPTED_BREAKING_BASELINE,
): { breaking: string[]; accepted: string[] } {
  const remaining = [...breaking];
  const accepted: string[] = [];
  for (const entry of baseline) {
    if (!entry.baseCommits.includes(baseCommit)) continue;
    const index = remaining.indexOf(entry.breaking);
    if (index === -1) continue;
    remaining.splice(index, 1);
    accepted.push(entry.breaking);
  }
  return { breaking: remaining, accepted };
}
