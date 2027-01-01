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
function resolveSchema(doc: OpenAPIObject, node: unknown, depth = 0): JsonObject | null {
  if (!isObject(node)) return null;
  const ref = node.$ref;
  if (typeof ref === 'string' && ref.startsWith('#/') && depth < 8) {
    const target = ref
      .slice(2)
      .split('/')
      .reduce<unknown>((acc, part) => (isObject(acc) ? acc[part] : undefined), doc as unknown);
    return resolveSchema(doc, target, depth + 1);
  }
  return node;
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

function parameterMap(parameters: unknown): Map<string, JsonObject> {
  const map = new Map<string, JsonObject>();
  if (!Array.isArray(parameters)) return map;
  for (const parameter of parameters) {
    if (isObject(parameter))
      map.set(`${String(parameter.in)}:${String(parameter.name)}`, parameter);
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
  const beforeJson = isObject(before) ? before['application/json'] : undefined;
  const afterJson = isObject(after) ? after['application/json'] : undefined;
  if (isObject(beforeJson) && !isObject(afterJson)) {
    out.push(`${where}: application/json removed`);
    return;
  }
  if (!isObject(beforeJson) && isObject(afterJson) && mode === 'request') return;
  if (!isObject(beforeJson) || !isObject(afterJson)) return;
  compareSchema(beforeJson.schema, afterJson.schema, where, mode, prevDoc, nextDoc, out, 0);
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
  if (depth > 12) return;
  const before = resolveSchema(prevDoc, beforeRaw);
  const after = resolveSchema(nextDoc, afterRaw);
  if (!before && !after) return;
  if (before && !after) {
    out.push(`${where}: schema removed`);
    return;
  }
  if (!before || !after) return;

  const beforeTypes = typeSet(before);
  const afterTypes = typeSet(after);
  if (beforeTypes.length > 0 && afterTypes.length === 0) {
    out.push(`${where}: type ${beforeTypes.join('|')} removed`);
  } else if (beforeTypes.length > 0 && beforeTypes.join('|') !== afterTypes.join('|')) {
    out.push(`${where}: type ${beforeTypes.join('|')} -> ${afterTypes.join('|')}`);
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

function compareOperation(
  before: JsonObject,
  after: JsonObject,
  label: string,
  prevDoc: OpenAPIObject,
  nextDoc: OpenAPIObject,
  out: string[],
): void {
  const beforeSecurity = Array.isArray(before.security) ? before.security : [];
  const afterSecurity = Array.isArray(after.security) ? after.security : [];
  if (beforeSecurity.length === 0 && afterSecurity.length > 0) {
    out.push(`${label}: now requires authentication`);
  }

  const beforeParams = parameterMap(before.parameters);
  const afterParams = parameterMap(after.parameters);
  for (const [key, parameter] of beforeParams) {
    const now = afterParams.get(key);
    if (!now) {
      out.push(`${label}: parameter ${key} removed`);
      continue;
    }
    if (parameter.required !== true && now.required === true) {
      out.push(`${label}: parameter ${key} is now required`);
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
  const beforeBody = isObject(before.requestBody) ? before.requestBody : null;
  const afterBody = isObject(after.requestBody) ? after.requestBody : null;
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
    const was = beforeResponses[status];
    const now = afterResponses[status];
    if (!isObject(now)) {
      out.push(`${label}: response ${status} removed`);
      continue;
    }
    if (!isObject(was)) continue;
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
      compareOperation(before, after, label, previous, next, breaking);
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
