import { INestApplication } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import request from 'supertest';
import {
  API_VERSION,
  OPENAPI_VERSION,
  buildOpenApi,
  nullableToTypeUnion,
  toOpenApi31,
} from '../src/openapi/spec';
import { SWAGGER_JSON_PATH, SWAGGER_UI_PATH } from '../src/openapi/swagger';
import { createApp } from './helpers';

/**
 * WP39: the published contract itself. The contract suite next door proves every documented
 * route answers as documented; this one proves the document is OpenAPI 3.1, that it covers
 * exactly the routes the app serves, and that Swagger UI is mounted where the order puts it.
 */

const pkg = JSON.parse(readFileSync(resolve(__dirname, '../package.json'), 'utf8')) as {
  version: string;
};

type Operations = Record<string, unknown>;
type Document = { openapi: string; info: { version: string }; paths: Record<string, Operations> };

/**
 * Routes the API serves that are deliberately outside the published contract.
 *
 * A controller marked `@ApiExcludeController` is served but documented nowhere, on purpose.
 * Naming each one here keeps the census exact: the list is a decision someone made, not a
 * category the test learned to ignore.
 */
const SERVED_BUT_NOT_IN_THE_CONTRACT = new Map<string, string>([
  [
    'GET /metrics',
    'MetricsController is @ApiExcludeController: the body is Prometheus text, not a JSON operation',
  ],
]);

/** The routes the running app serves, in the same `METHOD /path/{param}` shape the document uses. */
function servedRoutes(app: INestApplication): Set<string> {
  const instance = app.getHttpAdapter().getInstance() as {
    router?: { stack: { route?: { path: string; methods: Record<string, boolean> } }[] };
    _router?: { stack: { route?: { path: string; methods: Record<string, boolean> } }[] };
  };
  const router = instance.router ?? instance._router;
  if (!router) throw new Error('the express router is not reachable, so routes cannot be compared');
  const routes = new Set<string>();
  // Swagger UI mounts its own express routes (/api/docs, its assets, /api/docs-json,
  // /api/docs-yaml). They serve the documentation rather than the API, so they are not part of
  // the contract.
  const docs = `/${SWAGGER_UI_PATH}`;
  const isDocsRoute = (path: string) =>
    path === docs || path.startsWith(`${docs}/`) || path.startsWith(`${docs}-`);
  for (const layer of router.stack) {
    if (!layer.route) continue;
    if (isDocsRoute(layer.route.path)) continue;
    // Nest mounts module middleware as an all-methods route on the wildcard (`/*splat`).
    // That layer filters requests in front of the API; it serves nothing, has no operation
    // and no schema, so it is not part of the contract.
    if (layer.route.path.includes('*splat')) continue;
    // A router mount - the version prefix and the excluded operational paths (WP63) - is
    // registered for every HTTP method at once and serves nothing itself; an operation has
    // one verb. Reading the mounts as operations would invent a route per verb per mount.
    if (Object.keys(layer.route.methods).length > 3) continue;
    const path = layer.route.path.replace(/:([A-Za-z0-9_]+)/g, '{$1}');
    for (const method of Object.keys(layer.route.methods)) {
      const route = `${method.toUpperCase()} ${path}`;
      if (SERVED_BUT_NOT_IN_THE_CONTRACT.has(route)) continue;
      routes.add(route);
    }
  }
  return routes;
}

function documentedRoutes(document: Document): Set<string> {
  const routes = new Set<string>();
  for (const [path, operations] of Object.entries(document.paths)) {
    for (const method of Object.keys(operations)) routes.add(`${method.toUpperCase()} ${path}`);
  }
  return routes;
}

describe('the OpenAPI 3.1 contract', () => {
  let app: INestApplication;
  let document: Document;

  beforeAll(async () => {
    app = await createApp();
    document = buildOpenApi(app) as unknown as Document;
  }, 120_000);

  afterAll(async () => {
    await app.close();
  });

  it('is OpenAPI 3.1, and carries no 3.0-only nullable keyword anywhere', () => {
    expect(OPENAPI_VERSION.startsWith('3.1.')).toBe(true);
    expect(document.openapi).toBe(OPENAPI_VERSION);
    expect(JSON.stringify(document)).not.toContain('"nullable"');
  });

  it('documents every route the application serves, and invents none', () => {
    const served = servedRoutes(app);
    const documented = documentedRoutes(document);
    expect(served.size).toBeGreaterThan(20);
    expect([...served].filter((route) => !documented.has(route))).toEqual([]);
    expect([...documented].filter((route) => !served.has(route))).toEqual([]);
  });

  it('serves Swagger UI at /api/docs and the same document at /api/docs-json', async () => {
    const http = app.getHttpServer();
    const ui = await request(http).get(`/${SWAGGER_UI_PATH}`).expect(200);
    expect(ui.text).toContain('swagger-ui');
    const json = await request(http).get(`/${SWAGGER_JSON_PATH}`).expect(200);
    expect(json.body.openapi).toBe(OPENAPI_VERSION);
    expect(json.body.paths).toEqual(document.paths);
  });

  it('publishes the package version as info.version', () => {
    expect(API_VERSION).toBe(pkg.version);
    expect(document.info.version).toBe(API_VERSION);
  });

  it('gives every operation a response, and every response that has a body a JSON schema', () => {
    const problems: string[] = [];
    for (const [path, operations] of Object.entries(document.paths)) {
      for (const [method, operation] of Object.entries(operations)) {
        const responses = (
          operation as {
            responses?: Record<string, { content?: Record<string, { schema?: unknown }> }>;
          }
        ).responses;
        const codes = Object.keys(responses ?? {});
        if (codes.length === 0) problems.push(`${method.toUpperCase()} ${path}: no response`);
        for (const code of codes) {
          if (code === '204') continue;
          /* A JSON answer must carry a JSON schema. The two photo-serve
             operations answer the image itself, so their schema is the
             binary string under the image content types they declare;
             demanding a JSON schema there would document a body the
             endpoint never sends. Either way a schema is required. */
          const content = responses?.[code]?.content ?? {};
          const hasSchema = Object.values(content).some((entry) => entry?.schema);
          if (!hasSchema) {
            problems.push(`${method.toUpperCase()} ${path} ${code}: no schema`);
          }
        }
      }
    }
    expect(problems).toEqual([]);
  });
});

describe('the 3.0 to 3.1 conversion', () => {
  it('turns nullable into a type union, and a bare nullable into anyOf with null', () => {
    expect(nullableToTypeUnion({ type: 'string', nullable: true })).toEqual({
      type: ['string', 'null'],
    });
    expect(nullableToTypeUnion({ type: ['number'], nullable: true })).toEqual({
      type: ['number', 'null'],
    });
    expect(nullableToTypeUnion({ type: ['string', 'null'], nullable: true })).toEqual({
      type: ['string', 'null'],
    });
    expect(nullableToTypeUnion({ type: 'null', nullable: true })).toEqual({ type: 'null' });
    expect(nullableToTypeUnion({ enum: ['a', null], nullable: true })).toEqual({
      enum: ['a', null],
    });
    expect(nullableToTypeUnion({ description: 'x', nullable: true })).toEqual({
      anyOf: [{ description: 'x' }, { type: 'null' }],
    });
  });

  it('leaves a node that is not nullable, and a literal example, alone', () => {
    expect(nullableToTypeUnion({ type: 'string' })).toEqual({ type: 'string' });
    expect(
      toOpenApi31({
        example: { nullable: true },
        properties: { a: { type: 'string', nullable: true } },
      }),
    ).toEqual({
      example: { nullable: true },
      properties: { a: { type: ['string', 'null'] } },
    });
    expect(toOpenApi31([{ type: 'boolean', nullable: true }])).toEqual([
      { type: ['boolean', 'null'] },
    ]);
    expect(toOpenApi31('plain')).toBe('plain');
  });
});
