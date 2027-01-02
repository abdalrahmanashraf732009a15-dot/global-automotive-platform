import { requestIdMiddleware, ulid } from './request-id';

const ULID_SHAPE = /^[0-9ABCDEFGHJKMNPQRSTVWXYZ]{26}$/;

describe('ulid', () => {
  it('is 26 Crockford base32 characters', () => {
    for (let i = 0; i < 50; i++) {
      expect(ulid()).toMatch(ULID_SHAPE);
    }
  });

  it('encodes the timestamp in the first ten characters', () => {
    expect(ulid(0).slice(0, 10)).toBe('0000000000');
    expect(ulid(1).slice(0, 10)).toBe('0000000001');
    expect(ulid(32).slice(0, 10)).toBe('0000000010');
    expect(ulid(32 ** 9).slice(0, 10)).toBe('1000000000');
    // Later timestamps sort after earlier ones.
    expect(ulid(1_700_000_000_000).slice(0, 10) > ulid(1_600_000_000_000).slice(0, 10)).toBe(true);
  });

  it('does not repeat itself for the same timestamp', () => {
    const seen = new Set(Array.from({ length: 200 }, () => ulid(1_700_000_000_000)));
    expect(seen.size).toBe(200);
  });
});

describe('requestIdMiddleware', () => {
  function run(incoming: string | undefined) {
    const req: Record<string, unknown> = { header: jest.fn(() => incoming) };
    const res = { setHeader: jest.fn() };
    const next = jest.fn();
    requestIdMiddleware(req as never, res as never, next);
    return { req, res, next };
  }

  it('keeps a well-formed incoming x-request-id', () => {
    for (const incoming of ['abcdefgh', 'AbC-123_xYz', 'a'.repeat(64), '12345678']) {
      const { req, res, next } = run(incoming);
      expect(req.id).toBe(incoming);
      expect(res.setHeader).toHaveBeenCalledWith('x-request-id', incoming);
      expect(next).toHaveBeenCalledTimes(1);
    }
  });

  it('replaces a missing or malformed incoming id with a fresh ULID', () => {
    for (const incoming of [
      undefined,
      '',
      'short',
      'a'.repeat(65),
      'has spaces in it',
      'dot.separated.id',
      'slash/separated/id',
      'ünïcode-identifier',
    ]) {
      const { req, res, next } = run(incoming);
      expect(req.id).toMatch(ULID_SHAPE);
      expect(req.id).not.toBe(incoming);
      expect(res.setHeader).toHaveBeenCalledWith('x-request-id', req.id);
      expect(next).toHaveBeenCalledTimes(1);
    }
  });

  it('reads the header by its lowercase name', () => {
    const { req } = run('abcdefgh');
    expect(req.header).toHaveBeenCalledWith('x-request-id');
  });
});
