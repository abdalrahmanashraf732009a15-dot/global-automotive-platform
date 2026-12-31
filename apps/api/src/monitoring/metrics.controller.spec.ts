import { MetricsController } from './metrics.controller';
import { MetricsRegistry } from './metrics.registry';
import type { AppConfig } from '../config/env';

function controller(token: string | null): MetricsController {
  return new MetricsController(new MetricsRegistry(), {
    metricsScrapeToken: token,
  } as AppConfig);
}

describe('metrics scrape gate', () => {
  it('stays open when no token is configured (documented scrape path)', () => {
    expect(controller(null).scrape({ headers: {} })).toBe('');
  });

  it('requires the configured bearer token', () => {
    const c = controller('a'.repeat(32));
    expect(() => c.scrape({ headers: {} })).toThrow(
      expect.objectContaining({
        response: expect.objectContaining({ code: 'METRICS_UNAUTHORIZED' }),
      }),
    );
    expect(() => c.scrape({ headers: { authorization: `Bearer ${'b'.repeat(32)}` } })).toThrow();
    expect(c.scrape({ headers: { authorization: `Bearer ${'a'.repeat(32)}` } })).toBe('');
  });
});
