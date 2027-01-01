/**
 * AUTH_THROTTLE is read from process.env at import time (the @Throttle decorator
 * evaluates before DI config exists), so each case re-imports the module with a
 * fresh registry after setting the variable.
 */
describe('AUTH_THROTTLE', () => {
  const KEY = 'AUTH_RATE_LIMIT_PER_MINUTE';
  const saved = process.env[KEY];

  afterEach(() => {
    if (saved === undefined) delete process.env[KEY];
    else process.env[KEY] = saved;
    jest.resetModules();
  });

  async function load(value: string | undefined) {
    if (value === undefined) delete process.env[KEY];
    else process.env[KEY] = value;
    jest.resetModules();
    return import('./auth-throttle');
  }

  it('defaults to 10 per minute when the variable is unset or empty', async () => {
    expect((await load(undefined)).AUTH_THROTTLE).toEqual({ limit: 10, ttl: 60_000 });
    expect((await load('')).AUTH_THROTTLE).toEqual({ limit: 10, ttl: 60_000 });
  });

  it('reads an explicit limit, keeping the one-minute window', async () => {
    expect((await load('25')).AUTH_THROTTLE).toEqual({ limit: 25, ttl: 60_000 });
    expect((await load('1')).AUTH_THROTTLE).toEqual({ limit: 1, ttl: 60_000 });
  });

  it.each(['0', '-3', '2.5', 'abc', 'ten'])(
    'refuses a limit that is not an integer >= 1: %s',
    async (value) => {
      await expect(load(value)).rejects.toThrow(
        `AUTH_RATE_LIMIT_PER_MINUTE must be an integer >= 1 (got "${value}")`,
      );
    },
  );
});
