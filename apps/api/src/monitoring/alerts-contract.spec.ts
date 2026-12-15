/**
 * The alert rules and the scrape have to agree.
 *
 * A rule that names a metric the API does not export never fires, and nothing
 * else in the pipeline says so: Prometheus accepts the expression, the rule
 * sits in the "inactive" state, and the alert is silently absent. This test
 * reads ops/monitoring/alerts.yml, collects every metric name its expressions
 * use, and asserts each one is present in the scrape the API actually serves.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { AppConfig } from '../config/env';
import type { Db } from '../db/db.module';
import { registerRuntimeCollectors } from './collectors';
import { HealthService } from './health.service';
import { MetricsMiddleware } from './metrics.middleware';
import { MetricsRegistry } from './metrics.registry';

const RULES = resolve(__dirname, '../../../../ops/monitoring/alerts.yml');

/** Metric names are the ones this project exports; PromQL functions and keywords are not. */
const METRIC = /\b([a-z_][a-z0-9_]*(?:_total|_bucket|_seconds|_bytes|_connections|_status))\b/g;

function fakeDb(): Db {
  return {
    query: async () => [{ applied: 1 }],
    pool: { totalCount: 0, idleCount: 0, waitingCount: 0, options: { max: 10 } },
  } as unknown as Db;
}

describe('alert rules', () => {
  const text = readFileSync(RULES, 'utf8');
  const expressions = [...text.matchAll(/^\s*expr:\s*(.+)$/gm)].map((m) => m[1]);
  const used = new Set<string>();
  for (const expression of expressions)
    for (const match of expression.matchAll(METRIC)) used.add(match[1]);

  const scrape = (() => {
    const metrics = new MetricsRegistry();
    // The same three families the module's middleware creates...
    new MetricsMiddleware(metrics);
    // ...and the health families, and the collectors.
    new HealthService(fakeDb(), { buildSha: 'sha-test' } as AppConfig, metrics, null);
    registerRuntimeCollectors(metrics, fakeDb(), { buildSha: 'sha-test' } as AppConfig);
    return metrics.render();
  })();

  it('finds the rules at all', () => {
    expect(expressions.length).toBeGreaterThan(0);
    expect(used.size).toBeGreaterThan(0);
  });

  it('only names metrics the scrape exports', () => {
    const exported = new Set(
      [...scrape.matchAll(/^# TYPE ([a-z_][a-z0-9_]*) /gm)].map((m) => m[1]),
    );
    // A histogram exports its family name, and rules address its _bucket series.
    const missing = [...used].filter(
      (name) => !exported.has(name) && !exported.has(name.replace(/_bucket$/, '')),
    );
    expect(missing).toEqual([]);
  });

  it('gives every rule an expression, a duration and a severity', () => {
    const alerts = [...text.matchAll(/^\s*-\s*alert:\s*(\S+)$/gm)].map((m) => m[1]);
    expect(alerts.length).toBe(expressions.length);
    expect(alerts.length).toBe([...text.matchAll(/^\s*for:\s*\S+$/gm)].length);
    expect(alerts.length).toBe([...text.matchAll(/^\s*severity:\s*\S+$/gm)].length);
    expect(new Set(alerts).size).toBe(alerts.length);
  });
});
