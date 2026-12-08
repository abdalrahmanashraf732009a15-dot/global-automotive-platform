import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp } from './helpers';
import { loadConfig } from '../src/config/env';

const VALID_ENV = {
  JWT_ACCESS_SECRET: 'test-secret-test-secret-test-secret-0123456789',
} as NodeJS.ProcessEnv;

/**
 * The catalogue read limit and the 429 a reader can act on. Before this, reads shared the
 * 60/minute default, so one page open cost two of them and a normal reading session ended in a
 * 500; and the 429 carried the framework's exception text with a Retry-After in milliseconds.
 */
describe('catalogue read limit', () => {
  it('defaults to 600 a minute and refuses a value that is not a count', () => {
    expect(loadConfig(VALID_ENV).rateLimitReadsPerMinute).toBe(600);
    expect(
      loadConfig({ ...VALID_ENV, RATE_LIMIT_READS_PER_MINUTE: '900' }).rateLimitReadsPerMinute,
    ).toBe(900);
    expect(() => loadConfig({ ...VALID_ENV, RATE_LIMIT_READS_PER_MINUTE: '0' })).toThrow(
      /RATE_LIMIT_READS_PER_MINUTE/,
    );
    expect(() => loadConfig({ ...VALID_ENV, RATE_LIMIT_READS_PER_MINUTE: 'ten' })).toThrow(
      /RATE_LIMIT_READS_PER_MINUTE/,
    );
  });

  it('applies the read limit to the catalogue routes themselves', async () => {
    const app = await createApp({ rateLimitReadsPerMinute: 2 });
    try {
      const server = app.getHttpServer();
      const ip = { 'X-Forwarded-For': '198.51.100.9' };
      await request(server).get('/vehicles?take=0').set(ip).expect(200);
      await request(server).get('/vehicles?take=0').set(ip).expect(200);
      const limited = await request(server).get('/vehicles?take=0').set(ip).expect(429);
      expect(limited.body.code).toBe('RATE_LIMITED');
      expect(limited.body.message).toMatch(/2 requests per 60 seconds/);
    } finally {
      await app.close();
    }
  });

  describe('with the default bucket set to 2 a minute', () => {
    let app: INestApplication;
    beforeAll(async () => {
      app = await createApp({ rateLimitPerMinute: 2 });
    });
    afterAll(async () => {
      if (app) await app.close();
    });

    it('does not hold a catalogue read to the write default', async () => {
      const server = app.getHttpServer();
      const ip = { 'X-Forwarded-For': '198.51.100.7' };
      // Five reads on the list route: a write route with the same bucket would answer 429 by
      // the third. The read route carries its own limit, so all five are answered.
      for (let i = 0; i < 5; i += 1) {
        await request(server).get('/vehicles?take=0').set(ip).expect(200);
      }
    });

    it('answers 429 with the shared error body and a Retry-After in seconds', async () => {
      const server = app.getHttpServer();
      const ip = { 'X-Forwarded-For': '198.51.100.8' };
      await request(server).get('/health').set(ip).expect(200);
      await request(server).get('/health').set(ip).expect(200);
      const limited = await request(server).get('/health').set(ip).expect(429);

      expect(limited.body.statusCode).toBe(429);
      expect(limited.body.code).toBe('RATE_LIMITED');
      // A sentence a person can read, not the framework's exception text.
      expect(limited.body.message).toMatch(/2 requests per 60 seconds/);
      expect(limited.body.message).not.toMatch(/ThrottlerException/);
      // The body keeps the one documented shape: no object smuggled into `details`.
      expect(limited.body.details).toBeUndefined();

      // Seconds, not the millisecond block the library wrote before: a one-minute block has to
      // read as 60, not 60000.
      const retryAfter = Number(limited.headers['retry-after']);
      expect(Number.isInteger(retryAfter)).toBe(true);
      expect(retryAfter).toBeGreaterThan(0);
      expect(retryAfter).toBeLessThanOrEqual(60);
    });
  });
});
