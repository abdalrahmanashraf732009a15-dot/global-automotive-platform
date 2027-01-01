import type { OpenAPIObject } from '@nestjs/swagger';
import { diffContracts } from '../src/openapi/breaking';

/**
 * WP39: the breaking-change detector behind `pnpm --filter @gap/api openapi:breaking`. Each case
 * is a change a client can feel, so the rules in README are tested and not just described.
 * Labels name the media type (`response 200 application/json.state`): every media type is
 * contract, not just JSON, so the expectations below carry it.
 */

function doc(paths: Record<string, unknown>, version = '0.2.0'): OpenAPIObject {
  return { openapi: '3.1.0', info: { title: 'test', version }, paths } as unknown as OpenAPIObject;
}

/** An operation answering 200 with `schema` and nothing else. */
function op(schema?: unknown, extra: Record<string, unknown> = {}): Record<string, unknown> {
  const responses =
    schema === undefined
      ? { '204': { description: 'no content' } }
      : { '200': { description: 'ok', content: { 'application/json': { schema } } } };
  return { responses, ...extra };
}

const objectSchema = (properties: Record<string, unknown>, required?: string[]) => ({
  type: 'object',
  properties,
  ...(required ? { required } : {}),
});

describe('diffContracts', () => {
  it('reports nothing for an unchanged contract', () => {
    const before = doc({ '/a': { get: op(objectSchema({ id: { type: 'string' } })) } });
    expect(diffContracts(before, before)).toEqual({
      breaking: [],
      additive: [],
      versionChanged: false,
      versionMajorBumped: false,
    });
  });

  it('calls a new path or operation additive, not breaking', () => {
    const before = doc({ '/a': { get: op() } });
    const after = doc({ '/a': { get: op(), post: op() }, '/b': { get: op() } });
    const diff = diffContracts(before, after);
    expect(diff.breaking).toEqual([]);
    expect(diff.additive).toEqual(['added operation POST /a', 'added path /b']);
  });

  it('calls a removed path or operation breaking', () => {
    const before = doc({ '/a': { get: op(), post: op() }, '/b': { get: op() } });
    const after = doc({ '/a': { get: op() } });
    expect(diffContracts(before, after).breaking).toEqual([
      'removed operation POST /a',
      'removed path /b',
    ]);
  });

  it('calls a removed response status breaking', () => {
    const before = doc({
      '/a': {
        get: {
          responses: {
            '200': {
              description: 'ok',
              content: { 'application/json': { schema: { type: 'object' } } },
            },
            '404': { description: 'missing' },
          },
        },
      },
    });
    const after = doc({ '/a': { get: op({ type: 'object' }) } });
    expect(diffContracts(before, after).breaking).toEqual(['GET /a: response 404 removed']);
  });

  it('calls a field that becomes required in a request breaking', () => {
    const before = doc({
      '/a': {
        post: op(undefined, {
          requestBody: {
            required: true,
            content: { 'application/json': { schema: objectSchema({ q: { type: 'string' } }) } },
          },
        }),
      },
    });
    const after = doc({
      '/a': {
        post: op(undefined, {
          requestBody: {
            required: true,
            content: {
              'application/json': { schema: objectSchema({ q: { type: 'string' } }, ['q']) },
            },
          },
        }),
      },
    });
    expect(diffContracts(before, after).breaking).toEqual([
      'POST /a request application/json: field q is now required',
    ]);
  });

  it('calls a request body that becomes required breaking', () => {
    const before = doc({
      '/a': {
        post: op(undefined, {
          requestBody: { content: { 'application/json': { schema: { type: 'object' } } } },
        }),
      },
    });
    const after = doc({
      '/a': {
        post: op(undefined, {
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { type: 'object' } } },
          },
        }),
      },
    });
    expect(diffContracts(before, after).breaking).toEqual([
      'POST /a: request body is now required',
    ]);
  });

  it('calls a narrowed request enum breaking', () => {
    const before = doc({
      '/a': {
        post: op(undefined, {
          requestBody: {
            content: {
              'application/json': {
                schema: objectSchema({ state: { type: 'string', enum: ['a', 'b'] } }),
              },
            },
          },
        }),
      },
    });
    const after = doc({
      '/a': {
        post: op(undefined, {
          requestBody: {
            content: {
              'application/json': {
                schema: objectSchema({ state: { type: 'string', enum: ['a'] } }),
              },
            },
          },
        }),
      },
    });
    expect(diffContracts(before, after).breaking).toEqual([
      'POST /a request application/json.state: no longer accepts "b"',
    ]);
  });

  it('calls a field removed from a response, or a changed type, breaking', () => {
    const before = doc({
      '/a': { get: op(objectSchema({ id: { type: 'string' }, gone: { type: 'string' } })) },
    });
    const after = doc({ '/a': { get: op(objectSchema({ id: { type: 'number' } })) } });
    expect(diffContracts(before, after).breaking).toEqual([
      'GET /a response 200 application/json: field gone removed',
      'GET /a response 200 application/json.id: type string -> number',
    ]);
  });

  it('follows a $ref, and compares array items', () => {
    const make = (itemType: string): OpenAPIObject =>
      ({
        openapi: '3.1.0',
        info: { title: 'test', version: '0.2.0' },
        paths: {
          '/a': {
            get: {
              responses: {
                '200': {
                  description: 'ok',
                  content: {
                    'application/json': {
                      schema: { $ref: '#/components/schemas/List' },
                    },
                  },
                },
              },
            },
          },
        },
        components: {
          schemas: {
            List: {
              type: 'object',
              properties: { items: { type: 'array', items: { type: itemType } } },
            },
          },
        },
      }) as unknown as OpenAPIObject;
    expect(diffContracts(make('string'), make('number')).breaking).toEqual([
      'GET /a response 200 application/json.items[]: type string -> number',
    ]);
  });

  it('calls a removed or newly required parameter breaking', () => {
    const before = doc({
      '/a': {
        get: op(undefined, {
          parameters: [
            { name: 'take', in: 'query', required: false, schema: { type: 'number' } },
            { name: 'gone', in: 'query', schema: { type: 'string' } },
          ],
        }),
      },
    });
    const after = doc({
      '/a': {
        get: op(undefined, {
          parameters: [{ name: 'take', in: 'query', required: true, schema: { type: 'number' } }],
        }),
      },
    });
    expect(diffContracts(before, after).breaking).toEqual([
      'GET /a: parameter query:take is now required',
      'GET /a: parameter query:gone removed',
    ]);
  });

  it('calls a route that starts requiring authentication breaking', () => {
    const before = doc({ '/a': { get: op() } });
    const after = doc({ '/a': { get: op(undefined, { security: [{ bearer: [] }] }) } });
    expect(diffContracts(before, after).breaking).toEqual(['GET /a: now requires authentication']);
  });

  it('reads a 3.0 nullable field and the 3.1 type union that replaces it as the same type', () => {
    const before = doc({
      '/a': { get: op({ type: 'object', properties: { n: { type: 'string', nullable: true } } }) },
    });
    const after = doc({
      '/a': { get: op({ type: 'object', properties: { n: { type: ['string', 'null'] } } }) },
    });
    expect(diffContracts(before, after).breaking).toEqual([]);
  });

  it('reports whether the version moved, so a breaking change can be allowed with a bump', () => {
    const before = doc({ '/a': { get: op() } });
    const after = doc({}, '0.3.0');
    const diff = diffContracts(before, after);
    expect(diff.breaking).toEqual(['removed path /a']);
    expect(diff.versionChanged).toBe(true);
    expect(diff.versionMajorBumped).toBe(false);
  });

  it('calls response enum additions and new required parameters breaking', () => {
    const before = doc({
      '/a': { get: op(objectSchema({ state: { type: 'string', enum: ['a'] } })) },
    });
    const after = doc({
      '/a': {
        get: op(objectSchema({ state: { type: 'string', enum: ['a', 'b'] } }), {
          parameters: [
            { name: 'tenant', in: 'header', required: true, schema: { type: 'string' } },
          ],
        }),
      },
    });
    expect(diffContracts(before, after).breaking).toEqual([
      'GET /a: parameter header:tenant is now required',
      'GET /a response 200 application/json.state: response enum now includes "b"',
    ]);
  });

  it('only a major version increase allows a breaking change', () => {
    const before = doc({ '/a': { get: op() } }, '1.2.3');
    expect(diffContracts(before, doc({}, '1.2.4')).versionMajorBumped).toBe(false);
    expect(diffContracts(before, doc({}, '2.0.0')).versionMajorBumped).toBe(true);
  });
});
