import { ArgumentsHost, HttpException, Logger } from '@nestjs/common';
import { ErrorFilter, type ErrorBody } from './error.filter';

interface FakeRes {
  status: jest.Mock;
  json: jest.Mock;
}

function host(req: Record<string, unknown> = { id: 'req-1', method: 'GET' }) {
  const res: FakeRes = { status: jest.fn(), json: jest.fn() };
  res.status.mockReturnValue(res);
  const h = {
    switchToHttp: () => ({ getResponse: () => res, getRequest: () => req }),
  } as unknown as ArgumentsHost;
  return { res, h };
}

function bodyOf(res: FakeRes): ErrorBody {
  return res.json.mock.calls[0][0] as ErrorBody;
}

describe('ErrorFilter: HttpException mapping', () => {
  const filter = new ErrorFilter();

  it.each([
    [400, 'BAD_REQUEST'],
    [401, 'UNAUTHORIZED'],
    [403, 'FORBIDDEN'],
    [404, 'NOT_FOUND'],
    [409, 'CONFLICT'],
    [429, 'RATE_LIMIT_EXCEEDED'],
  ])('maps status %i to the default code %s', (status, code) => {
    const { res, h } = host();
    filter.catch(new HttpException('refused', status), h);
    expect(res.status).toHaveBeenCalledWith(status);
    expect(bodyOf(res)).toMatchObject({ statusCode: status, code, message: 'refused' });
    expect(bodyOf(res)).not.toHaveProperty('details');
  });

  it('falls back to ERROR for a status with no default code', () => {
    const { res, h } = host();
    filter.catch(new HttpException('teapot', 418), h);
    expect(bodyOf(res)).toMatchObject({ statusCode: 418, code: 'ERROR', message: 'teapot' });
  });

  it('prefers a custom code, message and details from the response object', () => {
    const { res, h } = host();
    filter.catch(
      new HttpException(
        { code: 'USER_NOT_FOUND', message: 'no such user', details: { id: 7 } },
        404,
      ),
      h,
    );
    expect(bodyOf(res)).toMatchObject({
      statusCode: 404,
      code: 'USER_NOT_FOUND',
      message: 'no such user',
      details: { id: 7 },
    });
  });

  it('reads details from errors when details is absent, and prefers details over errors', () => {
    let c = host();
    filter.catch(new HttpException({ message: 'm', errors: ['e1'] }, 400), c.h);
    expect(bodyOf(c.res).details).toEqual(['e1']);

    c = host();
    filter.catch(new HttpException({ message: 'm', details: 'd', errors: ['e1'] }, 400), c.h);
    expect(bodyOf(c.res).details).toBe('d');
  });

  it('keeps an explicit null details rather than dropping the key', () => {
    const { res, h } = host();
    filter.catch(new HttpException({ message: 'm', details: null }, 400), h);
    expect(bodyOf(res)).toHaveProperty('details', null);
  });

  it('turns a validation message array into VALIDATION_FAILED with the messages as details', () => {
    const { res, h } = host();
    filter.catch(
      new HttpException(
        { code: 'CUSTOM', message: ['email must be an email', 'name is short'] },
        400,
      ),
      h,
    );
    expect(bodyOf(res)).toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_FAILED',
      message: 'Validation failed',
      details: ['email must be an email', 'name is short'],
    });
  });

  it('ignores non-string code and message fields in the response object', () => {
    const { res, h } = host();
    filter.catch(new HttpException({ code: 42, message: 42 }, 409), h);
    expect(bodyOf(res).code).toBe('CONFLICT');
    expect(typeof bodyOf(res).message).toBe('string');
    expect(bodyOf(res).message).not.toBe('42');
  });

  it('handles a response object with no recognised fields', () => {
    const { res, h } = host();
    filter.catch(new HttpException({ other: true }, 400), h);
    expect(bodyOf(res)).toMatchObject({ statusCode: 400, code: 'BAD_REQUEST' });
    expect(bodyOf(res)).not.toHaveProperty('details');
  });

  it('echoes the request id and stamps an ISO timestamp', () => {
    const { res, h } = host({ id: 'abc-123', method: 'POST' });
    filter.catch(new HttpException('nope', 403), h);
    expect(bodyOf(res).requestId).toBe('abc-123');
    expect(Number.isNaN(Date.parse(bodyOf(res).timestamp))).toBe(false);
    expect(bodyOf(res).timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T.*Z$/);
  });

  it('reports requestId unknown when the request carries none', () => {
    const { res, h } = host({ method: 'GET' });
    filter.catch(new HttpException('nope', 403), h);
    expect(bodyOf(res).requestId).toBe('unknown');
  });
});

describe('ErrorFilter: unexpected errors', () => {
  let logSpy: jest.SpyInstance;

  beforeEach(() => {
    logSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => logSpy.mockRestore());

  it('hides the internals of an unexpected Error behind a generic 500 and logs it', () => {
    const { res, h } = host();
    new ErrorFilter().catch(new Error('database password is hunter2'), h);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(bodyOf(res)).toMatchObject({
      statusCode: 500,
      code: 'INTERNAL_ERROR',
      message: 'Internal server error',
      requestId: 'req-1',
    });
    expect(JSON.stringify(bodyOf(res))).not.toContain('hunter2');
    expect(logSpy).toHaveBeenCalledTimes(1);
    expect(String(logSpy.mock.calls[0][0])).toContain('hunter2');
  });

  it('logs a non-Error throw as its string form', () => {
    const filter = new ErrorFilter();
    let c = host();
    filter.catch('a thrown string', c.h);
    expect(bodyOf(c.res)).toMatchObject({ statusCode: 500, code: 'INTERNAL_ERROR' });
    expect(logSpy).toHaveBeenLastCalledWith('a thrown string');

    c = host();
    filter.catch({ weird: true }, c.h);
    expect(bodyOf(c.res).statusCode).toBe(500);
    expect(logSpy).toHaveBeenLastCalledWith('[object Object]');
  });

  it('does not log an HttpException', () => {
    const { h } = host();
    new ErrorFilter().catch(new HttpException('refused', 400), h);
    expect(logSpy).not.toHaveBeenCalled();
  });
});

describe('ErrorFilter: error tracker', () => {
  let logSpy: jest.SpyInstance;

  beforeEach(() => {
    logSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => logSpy.mockRestore());

  function tracked() {
    const capture = jest.fn();
    return { capture, filter: new ErrorFilter({ capture } as never) };
  }

  it('reports a 5xx HttpException as http_5xx with request context', () => {
    const { capture, filter } = tracked();
    const err = new HttpException('upstream down', 503);
    const { res, h } = host({
      id: 'req-9',
      method: 'POST',
      baseUrl: '/api/v1',
      route: { path: '/cars/:id' },
    });
    filter.catch(err, h);
    expect(res.status).toHaveBeenCalledWith(503);
    expect(capture).toHaveBeenCalledTimes(1);
    expect(capture).toHaveBeenCalledWith(
      err,
      expect.objectContaining({
        source: 'http_5xx',
        requestId: 'req-9',
        method: 'POST',
        route: '/api/v1/cars/:id',
        statusCode: 503,
      }),
    );
  });

  it('reports an unhandled throw as unhandled, route unmatched without a matched route', () => {
    const { capture, filter } = tracked();
    const err = new Error('boom');
    const { h } = host({ id: 'req-2', method: 'GET' });
    filter.catch(err, h);
    expect(capture).toHaveBeenCalledWith(
      err,
      expect.objectContaining({ source: 'unhandled', route: 'unmatched', statusCode: 500 }),
    );
  });

  it('does not report a 4xx', () => {
    const { capture, filter } = tracked();
    const { h } = host();
    filter.catch(new HttpException('refused', 429), h);
    expect(capture).not.toHaveBeenCalled();
  });

  it('answers normally when no tracker is configured', () => {
    const { res, h } = host();
    expect(() => new ErrorFilter().catch(new Error('boom'), h)).not.toThrow();
    expect(res.status).toHaveBeenCalledWith(500);
  });
});
