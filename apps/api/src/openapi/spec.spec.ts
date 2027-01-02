import { SwaggerModule } from '@nestjs/swagger';
import {
  API_VERSION,
  JSON_SCHEMA_DIALECT,
  OPENAPI_VERSION,
  buildOpenApi,
  nullableToTypeUnion,
  sortDocument,
  toOpenApi31,
} from './spec';

describe('openapi constants', () => {
  it('states the 3.1 version, contract version and JSON Schema dialect', () => {
    expect(OPENAPI_VERSION).toBe('3.1.0');
    expect(API_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    expect(JSON_SCHEMA_DIALECT).toBe('https://json-schema.org/draft/2020-12/schema');
  });
});

describe('nullableToTypeUnion', () => {
  it('turns a string type into a union with null, keeping sibling keys', () => {
    expect(nullableToTypeUnion({ type: 'string', nullable: true, description: 'x' })).toEqual({
      type: ['string', 'null'],
      description: 'x',
    });
  });

  it('leaves a node that is already only null as it is', () => {
    expect(nullableToTypeUnion({ type: 'null', nullable: true })).toEqual({ type: 'null' });
  });

  it('extends an array type, without duplicating null', () => {
    expect(nullableToTypeUnion({ type: ['number', 'string'], nullable: true })).toEqual({
      type: ['number', 'string', 'null'],
    });
    expect(nullableToTypeUnion({ type: ['string', 'null'], nullable: true })).toEqual({
      type: ['string', 'null'],
    });
  });

  it('leaves an enum that already lists null alone, apart from dropping nullable', () => {
    expect(nullableToTypeUnion({ enum: ['a', null], nullable: true })).toEqual({
      enum: ['a', null],
    });
  });

  it('wraps a node with no type to extend in anyOf with null', () => {
    expect(nullableToTypeUnion({ description: 'x', nullable: true })).toEqual({
      anyOf: [{ description: 'x' }, { type: 'null' }],
    });
    expect(nullableToTypeUnion({ $ref: '#/components/schemas/Car', nullable: true })).toEqual({
      anyOf: [{ $ref: '#/components/schemas/Car' }, { type: 'null' }],
    });
    expect(nullableToTypeUnion({ enum: ['a', 'b'], nullable: true })).toEqual({
      anyOf: [{ enum: ['a', 'b'] }, { type: 'null' }],
    });
  });

  it('returns a non-nullable node untouched, by reference', () => {
    const plain = { type: 'string' };
    expect(nullableToTypeUnion(plain)).toBe(plain);
    const explicitlyFalse = { type: 'string', nullable: false };
    expect(nullableToTypeUnion(explicitlyFalse)).toBe(explicitlyFalse);
    const notTrue = { type: 'string', nullable: 'yes' };
    expect(nullableToTypeUnion(notTrue)).toBe(notTrue);
  });

  it('does not mutate the input node', () => {
    const node = { type: 'string', nullable: true };
    nullableToTypeUnion(node);
    expect(node).toEqual({ type: 'string', nullable: true });
  });
});

describe('toOpenApi31', () => {
  it('converts nullable nodes at any depth, through objects and arrays', () => {
    expect(
      toOpenApi31({
        paths: {
          '/cars': {
            get: {
              responses: {
                '200': {
                  content: {
                    'application/json': {
                      schema: {
                        type: 'object',
                        properties: {
                          name: { type: 'string', nullable: true },
                          tags: { type: 'array', items: { type: 'string', nullable: true } },
                          either: {
                            anyOf: [{ type: 'number', nullable: true }, { type: 'boolean' }],
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      }),
    ).toEqual({
      paths: {
        '/cars': {
          get: {
            responses: {
              '200': {
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: {
                        name: { type: ['string', 'null'] },
                        tags: { type: 'array', items: { type: ['string', 'null'] } },
                        either: {
                          anyOf: [{ type: ['number', 'null'] }, { type: 'boolean' }],
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });
  });

  it('leaves literal values untouched, even when they carry a nullable field', () => {
    const literal = { nullable: true, nested: { type: 'string', nullable: true } };
    expect(
      toOpenApi31({
        example: literal,
        examples: { one: { value: literal } },
        default: literal,
        enum: [literal, null],
        value: literal,
        schema: { type: 'string', nullable: true },
      }),
    ).toEqual({
      example: literal,
      examples: { one: { value: literal } },
      default: literal,
      enum: [literal, null],
      value: literal,
      schema: { type: ['string', 'null'] },
    });
  });

  it('passes primitives and null through, and maps top-level arrays', () => {
    expect(toOpenApi31('plain')).toBe('plain');
    expect(toOpenApi31(42)).toBe(42);
    expect(toOpenApi31(true)).toBe(true);
    expect(toOpenApi31(null)).toBeNull();
    expect(toOpenApi31(undefined)).toBeUndefined();
    expect(toOpenApi31([{ type: 'boolean', nullable: true }, 'x', null])).toEqual([
      { type: ['boolean', 'null'] },
      'x',
      null,
    ]);
  });
});

describe('sortDocument', () => {
  it('sorts paths and component schemas and states the dialect', () => {
    const sorted = sortDocument({
      openapi: OPENAPI_VERSION,
      info: { title: 't', version: API_VERSION },
      paths: { '/z': {}, '/a': {}, '/m': {} },
      components: {
        securitySchemes: { bearer: { type: 'http', scheme: 'bearer' } },
        schemas: { Zebra: {}, Apple: {} },
      },
    } as never);
    expect(Object.keys(sorted.paths)).toEqual(['/a', '/m', '/z']);
    expect(Object.keys(sorted.components?.schemas ?? {})).toEqual(['Apple', 'Zebra']);
    expect((sorted as unknown as Record<string, unknown>).jsonSchemaDialect).toBe(
      JSON_SCHEMA_DIALECT,
    );
    expect(sorted.info).toEqual({ title: 't', version: API_VERSION });
    expect(sorted.components?.securitySchemes).toEqual({
      bearer: { type: 'http', scheme: 'bearer' },
    });
  });

  it('tolerates a document with no paths or components', () => {
    const sorted = sortDocument({
      openapi: OPENAPI_VERSION,
      info: { title: 't', version: '1' },
    } as never);
    expect(sorted.paths).toEqual({});
    expect(sorted.components).toEqual({ schemas: {} });
    expect((sorted as unknown as Record<string, unknown>).jsonSchemaDialect).toBe(
      JSON_SCHEMA_DIALECT,
    );
  });

  it('tolerates components without schemas', () => {
    const sorted = sortDocument({
      openapi: OPENAPI_VERSION,
      info: { title: 't', version: '1' },
      paths: {},
      components: { securitySchemes: {} },
    } as never);
    expect(sorted.components).toEqual({ securitySchemes: {}, schemas: {} });
  });
});

describe('buildOpenApi', () => {
  afterEach(() => jest.restoreAllMocks());

  it('converts and sorts the generated document', () => {
    const app = { marker: 'app' };
    const create = jest.spyOn(SwaggerModule, 'createDocument').mockReturnValue({
      openapi: OPENAPI_VERSION,
      info: { title: 'Global Automotive Platform API', version: API_VERSION },
      paths: {
        '/z': { get: { responses: {} } },
        '/a': {
          get: {
            responses: {
              '200': {
                description: 'ok',
                content: {
                  'application/json': { schema: { type: 'string', nullable: true } },
                },
              },
            },
          },
        },
      },
      components: { schemas: { Zebra: {}, Apple: { type: 'number', nullable: true } } },
    } as never);

    const document = buildOpenApi(app as never);

    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0]?.[0]).toBe(app);
    const config = create.mock.calls[0]?.[1] as unknown as Record<string, unknown>;
    expect(config.openapi).toBe(OPENAPI_VERSION);
    expect(Object.keys(document.paths)).toEqual(['/a', '/z']);
    expect(Object.keys(document.components?.schemas ?? {})).toEqual(['Apple', 'Zebra']);
    expect((document as unknown as Record<string, unknown>).jsonSchemaDialect).toBe(
      JSON_SCHEMA_DIALECT,
    );
    expect(JSON.stringify(document)).not.toContain('"nullable"');
    expect(JSON.stringify(document)).toContain('"null"');
  });
});
