import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';

/**
 * WP39: the OpenAPI 3.1 contract of this API.
 *
 * The document is generated from the controllers and DTOs, never written by hand. The committed
 * copy is `apps/api/openapi.json`; `pnpm --filter @gap/api openapi` regenerates it and the
 * contract suite fails when the two disagree. Swagger UI serves the same document at
 * `/api/docs` (see ./swagger.ts).
 */
export const OPENAPI_VERSION = '3.1.0';

/**
 * What clients read in `info.version`. It versions the published contract, not the build: a
 * breaking change to the contract bumps it (README, "The API contract"). It is kept equal to
 * `apps/api/package.json`'s version, and the contract suite checks that the two agree, so the
 * bump cannot be forgotten in one place and remembered in the other.
 */
export const API_VERSION = '0.2.0';

/** The dialect OpenAPI 3.1 schemas are written in. Stated explicitly so a validator cannot guess. */
export const JSON_SCHEMA_DIALECT = 'https://json-schema.org/draft/2020-12/schema';

type JsonObject = Record<string, unknown>;

/**
 * Keys whose value is data rather than a schema: a client sent it, or will read it. Walking
 * into them would rewrite an example object that happens to carry a `nullable` field.
 */
const LITERAL_KEYS = new Set(['example', 'examples', 'default', 'enum', 'value']);

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * OpenAPI 3.0 says "this may be null" with `nullable: true`. 3.1 is JSON Schema 2020-12, where
 * the same thing is a type union and `nullable` is not a keyword at all: a validator that meets
 * it ignores it, and a document that keeps it quietly stops saying "or null". Every nullable
 * node the decorators produce carries a type, so the conversion is a union of that type with
 * `null`. A node with no type to extend is wrapped in `anyOf` with `{type: 'null'}` so the
 * meaning survives, and an `enum` that already lists null is left alone because it is a union
 * on its own.
 */
export function nullableToTypeUnion(node: JsonObject): JsonObject {
  const { nullable, ...rest } = node;
  if (nullable !== true) return node;
  const type = rest.type;
  if (typeof type === 'string') {
    return { ...rest, type: type === 'null' ? type : [type, 'null'] };
  }
  if (Array.isArray(type)) {
    return { ...rest, type: type.includes('null') ? type : [...type, 'null'] };
  }
  if (Array.isArray(rest.enum) && rest.enum.includes(null)) return rest;
  return { anyOf: [rest, { type: 'null' }] };
}

/** Rewrites a generated 3.0 document into 3.1, leaving literal values untouched. */
export function toOpenApi31(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(toOpenApi31);
  if (!isObject(node)) return node;
  const converted = nullableToTypeUnion(node);
  const out: JsonObject = {};
  for (const [key, value] of Object.entries(converted)) {
    out[key] = LITERAL_KEYS.has(key) ? value : toOpenApi31(value);
  }
  return out;
}

/** Same entries, alphabetical: a regenerated file then differs only where the contract differs. */
function sortRecord(record: JsonObject): JsonObject {
  const out: JsonObject = {};
  for (const key of Object.keys(record).sort()) out[key] = record[key];
  return out;
}

/**
 * Puts the document in the order it is written to disk: paths and component schemas sorted,
 * the dialect stated. Nothing is dropped or added, so the file is the document.
 */
export function sortDocument(document: OpenAPIObject): OpenAPIObject {
  const paths = isObject(document.paths) ? document.paths : {};
  const components = isObject(document.components) ? document.components : {};
  const schemas = isObject(components.schemas) ? components.schemas : {};
  return {
    ...document,
    jsonSchemaDialect: JSON_SCHEMA_DIALECT,
    paths: sortRecord(paths),
    components: { ...components, schemas: sortRecord(schemas) },
  } as OpenAPIObject;
}

/** The document the running code serves, as OpenAPI 3.1. */
export function buildOpenApi(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setOpenAPIVersion(OPENAPI_VERSION)
    .setTitle('Global Automotive Platform API')
    .setDescription(
      'The routes this API serves today, generated from its controllers and DTOs. ' +
        'OpenAPI 3.1: a field that may be null is a type union with null, never a `nullable` flag.',
    )
    .setVersion(API_VERSION)
    .addBearerAuth()
    .addCookieAuth('gap_rt')
    .build();
  return sortDocument(toOpenApi31(SwaggerModule.createDocument(app, config)) as OpenAPIObject);
}
