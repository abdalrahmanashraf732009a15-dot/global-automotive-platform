import { scrubDeep, scrubStack, scrubText } from './pii';

describe('scrubbing personal data', () => {
  it('removes the shapes an error message is most likely to carry', () => {
    expect(scrubText('failed for ali@example.com')).toBe('failed for [email]');
    expect(scrubText('Authorization: Bearer abc.def-123_x')).toBe('Authorization: Bearer [token]');
    expect(
      scrubText('jwt eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N'),
    ).toBe('jwt [jwt]');
    expect(scrubText('connect postgresql://gap:secret@db:5432/gap')).toBe('connect [url]');
    expect(scrubText('GET /x?token=abcdef&page=2')).toBe('GET /x?token=[redacted]&page=2');
    expect(scrubText('client 203.0.113.9 timed out')).toBe('client [ip] timed out');
    expect(scrubText('card 4111 1111 1111 1111 refused')).toBe('card [card] refused');
    expect(scrubText('call +20 100 123 4567 now')).toBe('call [phone] now');
  });

  it('keeps ids, counts and timestamps, which is what makes a report useful', () => {
    const line = 'user 3f9a1c2b-0000-4000-8000-000000000000 failed 3 times at 1700000000000';
    expect(scrubText(line)).toBe(line);
  });

  it('drops the value of a key that names a secret, at any depth', () => {
    const scrubbed = scrubDeep({
      password: 'hunter2',
      nested: { email: 'a@b.co', accessToken: 'abc', count: 2 },
      list: [{ cookie: 'x' }],
      keep: 'visible',
    });
    expect(scrubbed).toEqual({
      password: '[redacted]',
      nested: { email: '[redacted]', accessToken: '[redacted]', count: 2 },
      list: [{ cookie: '[redacted]' }],
      keep: 'visible',
    });
  });

  it('scrubs strings inside a structure and an Error it is handed', () => {
    expect(scrubDeep({ note: 'wrote to ali@example.com' })).toEqual({ note: 'wrote to [email]' });
    const error = new Error('no row for ali@example.com');
    expect(scrubDeep(error)).toMatchObject({
      name: 'Error',
      message: 'no row for [email]',
    });
  });

  it('caps depth, length and array size instead of copying the whole request', () => {
    let deep: Record<string, unknown> = { end: true };
    for (let i = 0; i < 10; i++) deep = { next: deep };
    expect(JSON.stringify(scrubDeep(deep))).toContain('[depth-limit]');

    const long = 'x'.repeat(5000);
    expect(String(scrubDeep(long))).toHaveLength(2001);

    expect(scrubDeep(Array.from({ length: 80 }, (_, i) => i))).toHaveLength(50);
    expect(scrubDeep(() => 1)).toBe('[function]');
    expect(scrubDeep(Symbol('s'))).toBe('[function]');
    expect(scrubDeep(10n)).toBe('10');
    expect(scrubDeep(null)).toBeNull();
  });

  it('scrubs every line of a stack', () => {
    expect(scrubStack('Error: x\n    at f (/app/a.ts:1:1)')).toBe(
      'Error: x\n    at f (/app/a.ts:1:1)',
    );
    expect(scrubStack('Error: ali@example.com\n')).toBe('Error: [email]\n');
    expect(scrubStack(undefined)).toBeUndefined();
  });
});
