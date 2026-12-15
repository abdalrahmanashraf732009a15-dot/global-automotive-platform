/**
 * The alert rules and the scrape have to agree.
 *
 * A rule that names a metric the API does not export never fires, and nothing
 * else in the pipeline says so: Prometheus accepts the expression, the rule
 * sits in the "inactive" state, and the alert is silently absent. This test
 * reads ops/monitoring/alerts.yml, collects every metric name its expressions
 * use, and asserts each one is present in the scrape the API actually serves.
 *
 * Two things make that check real rather than decorative:
 *
 * 1. An `expr:` is read as a whole. A folded block (`expr: >-` followed by
 *    indented lines) is joined before its metric names are taken, so a
 *    multi-line rule is checked as thoroughly as a one-line one.
 * 2. A rule naming a metric that does not exist is proved to fail, so a parser
 *    that quietly stopped seeing anything could not pass this suite.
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

/** PromQL keywords and functions: they look like identifiers and are not metrics. */
const PROMQL = new Set([
  'and',
  'or',
  'unless',
  'by',
  'without',
  'on',
  'ignoring',
  'group_left',
  'group_right',
  'offset',
  'bool',
  'sum',
  'rate',
  'irate',
  'increase',
  'delta',
  'avg',
  'min',
  'max',
  'count',
  'count_values',
  'stddev',
  'stdvar',
  'topk',
  'bottomk',
  'quantile',
  'clamp',
  'clamp_min',
  'clamp_max',
  'histogram_quantile',
  'abs',
  'ceil',
  'floor',
  'round',
  'absent',
  'absent_over_time',
  'vector',
  'scalar',
  'time',
  'label_replace',
  'label_join',
  'sort',
  'sort_desc',
  'avg_over_time',
  'max_over_time',
  'min_over_time',
  'sum_over_time',
  'count_over_time',
  'changes',
  'resets',
  'deriv',
  'predict_linear',
  'holt_winters',
  'year',
  'month',
  'day_of_month',
  'day_of_week',
  'hour',
  'minute',
  'timestamp',
]);

/** Label names used by these rules, plus the ones Prometheus attaches itself. */
const LABELS = new Set([
  'le',
  'job',
  'instance',
  'service',
  'env',
  'alertname',
  'severity',
  'route',
  'method',
  'status',
  'check',
  'state',
  'build',
  'node',
  'family',
  'source',
  'result',
]);

/** Metrics Prometheus itself provides; they are not the API's to export. */
const PROMETHEUS_PROVIDED = new Set(['up', 'ALERTS', 'ALERTS_FOR_STATE']);

/** Every `expr:` in a Prometheus rule file, folded blocks joined into one line. */
export function parseExpressions(yaml: string): string[] {
  const lines = yaml.split('\n');
  const expressions: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const match = /^(\s*)expr:\s*(.*)$/.exec(lines[i]);
    if (!match) continue;
    const indent = match[1].length;
    const first = match[2].trim();
    const parts: string[] = [];
    // `>-`, `>`, `|-` and `|` introduce a block whose value is on the next lines.
    if (!/^[>|][+-]?$/.test(first)) parts.push(first);
    for (let j = i + 1; j < lines.length; j++) {
      const line = lines[j];
      if (line.trim() === '') continue;
      const lineIndent = line.length - line.trimStart().length;
      if (lineIndent <= indent) break;
      parts.push(line.trim());
    }
    expressions.push(parts.join(' ').replace(/\s+/g, ' ').trim());
  }
  return expressions;
}

/** Metric names an expression reads, with functions, labels and strings removed. */
export function metricNames(expression: string): string[] {
  // Label values are strings; `check="database"` must not look like a metric.
  const withoutStrings = expression.replace(/"[^"]*"|'[^']*'/g, '""');
  const names = new Set<string>();
  for (const match of withoutStrings.matchAll(/\b([a-zA-Z_:][a-zA-Z0-9_:]*)\b/g)) {
    const name = match[1];
    if (PROMQL.has(name) || LABELS.has(name)) continue;
    names.add(name);
  }
  return [...names];
}

/** Names an expression reads that the scrape does not export. */
export function missingMetrics(expressions: string[], scrape: string): string[] {
  const exported = new Set(
    [...scrape.matchAll(/^# TYPE ([a-zA-Z_:][a-zA-Z0-9_:]*) /gm)].map((m) => m[1]),
  );
  const missing = new Set<string>();
  for (const expression of expressions)
    for (const name of metricNames(expression)) {
      if (PROMETHEUS_PROVIDED.has(name)) continue;
      // A histogram exports its family name and rules address its _bucket series.
      if (exported.has(name) || exported.has(name.replace(/_bucket$/, ''))) continue;
      missing.add(name);
    }
  return [...missing];
}

function fakeDb(): Db {
  return {
    query: async () => [{ applied: 1 }],
    pool: { totalCount: 0, idleCount: 0, waitingCount: 0, options: { max: 10 } },
  } as unknown as Db;
}

describe('alert rules', () => {
  const text = readFileSync(RULES, 'utf8');
  const expressions = parseExpressions(text);
  const used = new Set(expressions.flatMap(metricNames));

  const scrape = (() => {
    const metrics = new MetricsRegistry();
    // The same three families the module's middleware creates...
    new MetricsMiddleware(metrics);
    // ...and the health families, and the collectors.
    new HealthService(
      fakeDb(),
      { buildSha: 'sha-test', expectedMigrations: 1 } as AppConfig,
      metrics,
      null,
    );
    registerRuntimeCollectors(metrics, fakeDb(), { buildSha: 'sha-test' } as AppConfig);
    return metrics.render();
  })();

  it('reads every expression as a whole, including folded blocks', () => {
    const alerts = [...text.matchAll(/^\s*-\s*alert:\s*(\S+)$/gm)].map((m) => m[1]);
    expect(alerts.length).toBeGreaterThan(0);
    expect(expressions.length).toBe(alerts.length);
    for (const expression of expressions) {
      expect(expression.length).toBeGreaterThan(0);
      // A block indicator or a lone '-' means the body was not read.
      expect(expression).not.toMatch(/^[>|][+-]?$/);
      expect(expression).not.toBe('-');
    }
    // The two folded rules are the ones a first-line parser loses: prove both
    // arrived with their second half, not just their first.
    expect(expressions.some((e) => e.includes('histogram_quantile') && e.includes('> 0.5'))).toBe(
      true,
    );
    expect(expressions.some((e) => e.includes('clamp_min') && e.includes('> 0.02'))).toBe(true);
  });

  it('checks at least three real metric names', () => {
    expect(used.size).toBeGreaterThanOrEqual(3);
    // The first appears only in a folded rule, so this also proves block parsing.
    expect(used.has('http_request_duration_seconds_bucket')).toBe(true);
    expect(used.has('http_requests_total')).toBe(true);
    expect(used.has('health_check_status')).toBe(true);
  });

  it('only names metrics the scrape exports', () => {
    expect(missingMetrics(expressions, scrape)).toEqual([]);
  });

  it('fails on a rule that names a metric which does not exist', () => {
    const invented = [
      'groups:',
      '  - name: invented',
      '    rules:',
      '      - alert: Invented',
      '        expr: >-',
      '          sum(rate(invented_metric_total{status=~"5.."}[5m]))',
      '          /',
      '          clamp_min(sum(rate(http_requests_total[5m])), 0.001)',
      '          > 0.02',
      '        for: 5m',
      '        labels:',
      '          severity: warning',
    ].join('\n');
    const inventedExpressions = parseExpressions(invented);
    expect(inventedExpressions).toHaveLength(1);
    expect(inventedExpressions[0]).toContain('invented_metric_total');
    // The real metric in the same expression still resolves; only the invented
    // one is reported, which is what makes the message useful.
    expect(missingMetrics(inventedExpressions, scrape)).toEqual(['invented_metric_total']);
  });

  it('gives every rule an expression, a duration and a severity', () => {
    const alerts = [...text.matchAll(/^\s*-\s*alert:\s*(\S+)$/gm)].map((m) => m[1]);
    expect(alerts.length).toBe([...text.matchAll(/^\s*for:\s*\S+$/gm)].length);
    expect(alerts.length).toBe([...text.matchAll(/^\s*severity:\s*\S+$/gm)].length);
    expect(new Set(alerts).size).toBe(alerts.length);
  });
});
