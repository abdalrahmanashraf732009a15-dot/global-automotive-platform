import { HttpException } from '@nestjs/common';
import { mapDbError } from './admin.service';

/**
 * The translation from a database refusal to the API's own code.
 *
 * These are the branches a request can only reach through a real refusal (a
 * licence with no evidence, a guard that fired, a table outside the allow-list),
 * so they are proved here directly rather than by provoking each constraint in an
 * integration test.
 */
const code = (err: unknown): { status: number; code: string } => {
  const mapped = mapDbError(err);
  expect(mapped).toBeInstanceOf(HttpException);
  const response = (mapped as HttpException).getResponse() as { code: string };
  return { status: (mapped as HttpException).getStatus(), code: response.code };
};

describe('mapDbError', () => {
  it('turns a row the function could not find into a 404', () => {
    expect(code({ code: 'no_data_found' })).toEqual({ status: 404, code: 'RECORD_NOT_FOUND' });
  });

  it('turns a table outside the allow-list into a 400', () => {
    expect(code({ code: 'invalid_parameter_value', message: 'Table not allowed' })).toEqual({
      status: 400,
      code: 'TABLE_NOT_ALLOWED',
    });
  });

  it('names the evidence a licence needs', () => {
    expect(
      code({
        code: 'check_violation',
        constraint: 'ck_license_verified_fields',
        message: 'violates check constraint',
      }),
    ).toEqual({ status: 409, code: 'LICENCE_EVIDENCE_REQUIRED' });
  });

  it('names an unapproved licence behind published content', () => {
    expect(
      code({
        code: 'check_violation',
        message: 'media_assets row cannot be published: licence is missing or not approved',
      }),
    ).toEqual({ status: 409, code: 'LICENCE_NOT_APPROVED' });
  });

  it('names the verification guard', () => {
    expect(code({ code: 'insufficient_privilege' })).toEqual({
      status: 400,
      code: 'VERIFICATION_GUARD',
    });
  });

  it('passes anything it does not recognise straight through', () => {
    const original = new Error('socket closed');
    expect(mapDbError(original)).toBe(original);
    expect(mapDbError('not an error')).toBeInstanceOf(Error);
  });
});
