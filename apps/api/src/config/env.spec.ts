import { loadConfig } from './env';

const baseEnv = {
  JWT_ACCESS_SECRET: 'x'.repeat(32),
  DATABASE_URL: 'postgresql://gap:local@localhost:5432/gap_dev',
} as NodeJS.ProcessEnv;

describe('loadConfig numeric validation', () => {
  it('refuses a non-numeric or out-of-range API port instead of booting with NaN', () => {
    expect(() => loadConfig({ ...baseEnv, API_PORT: 'not-a-port' })).toThrow(
      /API_PORT must be an integer between 1 and 65535/,
    );
    expect(() => loadConfig({ ...baseEnv, API_PORT: '70000' })).toThrow(
      /API_PORT must be an integer between 1 and 65535/,
    );
  });

  it('refuses a non-numeric or non-positive default rate limit', () => {
    expect(() => loadConfig({ ...baseEnv, RATE_LIMIT_PER_MINUTE: 'many' })).toThrow(
      /RATE_LIMIT_PER_MINUTE must be an integer >= 1/,
    );
    expect(() => loadConfig({ ...baseEnv, RATE_LIMIT_PER_MINUTE: '0' })).toThrow(
      /RATE_LIMIT_PER_MINUTE must be an integer >= 1/,
    );
  });

  it('marks a production runtime even when its phase label is private', () => {
    const cfg = loadConfig({ ...baseEnv, NODE_ENV: 'production', GAP_PHASE: 'private' });
    expect(cfg.productionRuntime).toBe(true);
    expect(cfg.port).toBe(4000);
    expect(cfg.rateLimitPerMinute).toBe(60);
  });
});
