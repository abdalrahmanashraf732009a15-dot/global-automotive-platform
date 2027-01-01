import type { OpenAPIObject } from '@nestjs/swagger';
import {
  ACCEPTED_BREAKING_BASELINE,
  applyAcceptedBreakingBaseline,
  diffContracts,
} from './breaking';

/**
 * The breaking-change gate must see the breaks clients feel, including the
 * ones that hide behind $refs, path-item parameters, unions and constraints.
 * Each case below once passed with `breaking: []`.
 */
function doc(paths: Record<string, unknown>, extra: Record<string, unknown> = {}): OpenAPIObject {
  return {
    openapi: '3.0.0',
    info: { title: 't', version: '1.0.0' },
    paths,
    ...extra,
  } as unknown as OpenAPIObject;
}

function getOp(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    get: {
      responses: {
        '200': {
          description: 'ok',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['id'],
                properties: { id: { type: 'string' } },
              },
            },
          },
        },
      },
      ...extra,
    },
  };
}

describe('diffContracts', () => {
  it('flags a response field that stops being guaranteed', () => {
    const before = doc({ '/x': getOp() });
    const after = doc({ '/x': getOp() });
    const paths = after.paths as unknown as Record<
      string,
      {
        get: {
          responses: Record<
            string,
            { content: Record<string, { schema: Record<string, unknown> }> }
          >;
        };
      }
    >;
    const schema = paths['/x'].get.responses['200'].content['application/json'].schema;
    delete schema.required;
    expect(diffContracts(before, after).breaking.join(' ')).toMatch(/no longer guaranteed/);
  });

  it('flags a removed oneOf variant', () => {
    const withUnion = (variants: unknown[]) =>
      doc({
        '/x': {
          get: {
            responses: {
              '200': {
                description: 'ok',
                content: { 'application/json': { schema: { oneOf: variants } } },
              },
            },
          },
        },
      });
    const before = withUnion([{ type: 'string' }, { type: 'number' }]);
    const after = withUnion([{ type: 'string' }]);
    expect(diffContracts(before, after).breaking.join(' ')).toMatch(/oneOf changed/);
  });

  it('flags a path-item parameter becoming required', () => {
    const before = doc({
      '/x': { parameters: [{ name: 'q', in: 'query', schema: { type: 'string' } }], ...getOp() },
    });
    const after = doc({
      '/x': {
        parameters: [{ name: 'q', in: 'query', required: true, schema: { type: 'string' } }],
        ...getOp(),
      },
    });
    expect(diffContracts(before, after).breaking.join(' ')).toMatch(
      /parameter query:q is now required/,
    );
  });

  it('resolves $ref parameters and request bodies', () => {
    const components = (required: boolean) => ({
      components: {
        parameters: { Q: { name: 'q', in: 'query', required, schema: { type: 'string' } } },
        requestBodies: {
          B: {
            required,
            content: {
              'application/json': {
                schema: { type: 'object', properties: { a: { type: 'string' } } },
              },
            },
          },
        },
      },
    });
    const paths = {
      '/x': {
        post: {
          parameters: [{ $ref: '#/components/parameters/Q' }],
          requestBody: { $ref: '#/components/requestBodies/B' },
          responses: { '200': { description: 'ok' } },
        },
      },
    };
    const breaking = diffContracts(
      doc(paths, components(false)),
      doc(paths, components(true)),
    ).breaking.join(' ');
    expect(breaking).toMatch(/parameter query:q is now required/);
    expect(breaking).toMatch(/request body is now required/);
  });

  it('flags a new document-level security requirement', () => {
    const before = doc({ '/x': getOp() });
    const after = doc({ '/x': getOp() }, { security: [{ bearer: [] }] });
    expect(diffContracts(before, after).breaking.join(' ')).toMatch(/global: now requires/);
  });

  it('flags format and constraint narrowing on requests', () => {
    const withBody = (schema: Record<string, unknown>) =>
      doc({
        '/x': {
          post: {
            requestBody: { content: { 'application/json': { schema } } },
            responses: { '200': { description: 'ok' } },
          },
        },
      });
    const before = withBody({
      type: 'object',
      properties: { d: { type: 'string', format: 'date', maxLength: 100 } },
    });
    const after = withBody({
      type: 'object',
      properties: { d: { type: 'string', format: 'date-time', maxLength: 5 } },
    });
    const breaking = diffContracts(before, after).breaking.join(' ');
    expect(breaking).toMatch(/format "date" -> "date-time"/);
    expect(breaking).toMatch(/constraint maxLength 100 -> 5/);
  });

  it('does not pass schemas nested past the comparison limit unseen', () => {
    const nest = (depth: number): Record<string, unknown> =>
      depth === 0 ? { type: 'string' } : { type: 'object', properties: { a: nest(depth - 1) } };
    const withSchema = (schema: Record<string, unknown>) =>
      doc({
        '/x': {
          get: {
            responses: {
              '200': {
                description: 'ok',
                content: { 'application/json': { schema } },
              },
            },
          },
        },
      });
    const breaking = diffContracts(withSchema(nest(16)), withSchema(nest(16))).breaking.join(' ');
    expect(breaking).toMatch(/deeper than the comparison limit/);
  });

  it('flags non-JSON media removal, request enum narrowing and security swaps', () => {
    const upload = (media: Record<string, unknown>) =>
      doc({
        '/x': {
          post: {
            requestBody: { content: media },
            responses: { '200': { description: 'ok' } },
          },
        },
      });
    const before = upload({
      'multipart/form-data': {
        schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } },
      },
    });
    const after = upload({
      'application/json': { schema: { type: 'object', properties: {} } },
    });
    expect(diffContracts(before, after).breaking.join(' ')).toMatch(/multipart\/form-data removed/);

    const body = (schema: Record<string, unknown>) => upload({ 'application/json': { schema } });
    expect(
      diffContracts(
        body({ type: 'object', properties: { s: { type: 'string' } } }),
        body({ type: 'object', properties: { s: { type: 'string', enum: ['a'] } } }),
      ).breaking.join(' '),
    ).toMatch(/request enum added/);

    const secured = (scheme: string) => doc({ '/x': getOp({ security: [{ [scheme]: [] }] }) });
    expect(diffContracts(secured('bearer'), secured('apiKey')).breaking.join(' ')).toMatch(
      /now requires authentication/,
    );
    expect(diffContracts(secured('bearer'), secured('bearer')).breaking).toEqual([]);
  });

  it('flags optional auth becoming mandatory and inherited security replacing an exemption', () => {
    const optional = doc({ '/x': getOp({ security: [{ bearer: [] }, {}] }) });
    const mandatory = doc({ '/x': getOp({ security: [{ bearer: [] }] }) });
    expect(diffContracts(optional, mandatory).breaking.join(' ')).toMatch(
      /now requires authentication/,
    );
    const exempt = doc({ '/x': getOp({ security: [] }) }, { security: [{ bearer: [] }] });
    const inherited = doc({ '/x': getOp() }, { security: [{ bearer: [] }] });
    expect(diffContracts(exempt, inherited).breaking.join(' ')).toMatch(
      /now requires authentication/,
    );
  });

  it('flags a restrictive request schema added where none existed', () => {
    const media = (schema?: Record<string, unknown>) =>
      doc({
        '/x': {
          post: {
            requestBody: {
              content: { 'application/json': schema ? { schema } : {} },
            },
            responses: { '200': { description: 'ok' } },
          },
        },
      });
    const breaking = diffContracts(
      media(),
      media({ type: 'object', required: ['a'], properties: { a: { type: 'string' } } }),
    ).breaking.join(' ');
    expect(breaking).toMatch(/field a is now required/);
  });

  it('flags additionalProperties schema type changes', () => {
    const body = (additionalProperties: Record<string, unknown>) =>
      doc({
        '/x': {
          post: {
            requestBody: {
              content: {
                'application/json': {
                  schema: { type: 'object', additionalProperties },
                },
              },
            },
            responses: { '200': { description: 'ok' } },
          },
        },
      });
    expect(
      diffContracts(body({ type: 'string' }), body({ type: 'number' })).breaking.join(' '),
    ).toMatch(/additionalProperties: type string -> number/);
  });

  it('flags a security scheme redefinition under the same name', () => {
    const withScheme = (scheme: Record<string, unknown>) =>
      doc(
        { '/x': getOp({ security: [{ auth: [] }] }) },
        { components: { securitySchemes: { auth: scheme } } },
      );
    const breaking = diffContracts(
      withScheme({ type: 'http', scheme: 'bearer' }),
      withScheme({ type: 'apiKey', in: 'header', name: 'X-Key' }),
    ).breaking.join(' ');
    expect(breaking).toMatch(/security scheme auth changed/);
  });

  it('flags parameter serialization changes, not spelled-out defaults', () => {
    const withParam = (parameter: Record<string, unknown>) =>
      doc({ '/x': getOp({ parameters: [{ name: 'q', in: 'query', ...parameter }] }) });
    expect(
      diffContracts(withParam({}), withParam({ style: 'deepObject', explode: true })).breaking.join(
        ' ',
      ),
    ).toMatch(/parameter query:q serialization changed/);
    expect(
      diffContracts(withParam({}), withParam({ style: 'form', explode: true })).breaking,
    ).toEqual([]);
  });

  it('still passes an unchanged contract', () => {
    expect(diffContracts(doc({ '/x': getOp() }), doc({ '/x': getOp() })).breaking).toEqual([]);
  });
});

/**
 * The one-time baseline is a recorded reviewer decision for one exact break
 * against exact bases, not a weakening of the gate: every near miss below
 * must still count as breaking.
 */
describe('applyAcceptedBreakingBaseline', () => {
  const line = 'GET /api/v1/users/me: response 404 removed';

  it('records exactly the thirty-three reviewer-decided breaks', () => {
    expect(ACCEPTED_BREAKING_BASELINE).toHaveLength(33);
    expect(ACCEPTED_BREAKING_BASELINE[0].breaking).toBe(line);
    for (const entry of ACCEPTED_BREAKING_BASELINE) {
      expect(entry.reason).toMatch(/Reviewer decision/);
      for (const commit of entry.baseCommits) expect(commit).toMatch(/^[0-9a-f]{40}$/);
    }
  });

  it('accepts the exact line only against a listed base commit', () => {
    for (const commit of ACCEPTED_BREAKING_BASELINE[0].baseCommits)
      expect(applyAcceptedBreakingBaseline([line], commit)).toEqual({
        breaking: [],
        accepted: [line],
      });
    const otherBase = '0'.repeat(40);
    expect(applyAcceptedBreakingBaseline([line], otherBase)).toEqual({
      breaking: [line],
      accepted: [],
    });
  });

  it('accepts one occurrence only and leaves every other break standing', () => {
    const commit = ACCEPTED_BREAKING_BASELINE[0].baseCommits[0];
    const other = 'GET /api/v1/users/me: response 403 removed';
    expect(applyAcceptedBreakingBaseline([line, line, other], commit)).toEqual({
      breaking: [line, other],
      accepted: [line],
    });
    expect(applyAcceptedBreakingBaseline([other], commit)).toEqual({
      breaking: [other],
      accepted: [],
    });
  });
});
