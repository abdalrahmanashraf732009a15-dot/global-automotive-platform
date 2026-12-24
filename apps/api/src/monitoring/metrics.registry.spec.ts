import {
  Counter,
  DEFAULT_BUCKETS,
  Gauge,
  Histogram,
  MAX_SERIES_PER_FAMILY,
  MetricsRegistry,
  formatValue,
} from './metrics.registry';

describe('MetricsRegistry', () => {
  it('renders a counter in the Prometheus text format', () => {
    const registry = new MetricsRegistry();
    const counter = registry.counter('http_requests_total', 'Requests handled.', [
      'method',
      'status',
    ]);
    counter.inc({ method: 'GET', status: '200' });
    counter.inc({ method: 'GET', status: '200' }, 2);
    expect(registry.render()).toBe(
      '# HELP http_requests_total Requests handled.\n' +
        '# TYPE http_requests_total counter\n' +
        'http_requests_total{method="GET",status="200"} 3\n',
    );
    expect(counter.value({ method: 'GET', status: '200' })).toBe(3);
    expect(counter.value({ method: 'GET', status: '404' })).toBe(0);
  });

  it('escapes the three characters the format reserves', () => {
    const registry = new MetricsRegistry();
    const counter = registry.counter('errors_total', 'A "quoted" help\nwith a newline.', ['where']);
    counter.inc({ where: 'a"b\\c\nd' });
    const out = registry.render();
    expect(out).toContain('# HELP errors_total A "quoted" help\\nwith a newline.');
    expect(out).toContain('errors_total{where="a\\"b\\\\c\\nd"} 1');
  });

  it('refuses a sample whose labels do not match the family', () => {
    const registry = new MetricsRegistry();
    const counter = registry.counter('c_total', 'help', ['a']);
    expect(() => counter.inc({ b: 'x' })).toThrow(/requires label "a"/);
    expect(() => counter.inc({ a: 'x', b: 'y' })).toThrow(/unknown label/);
    expect(() => registry.counter('c_total', 'again')).toThrow(/duplicate metric/);
  });

  it('refuses a negative or non-finite counter increment', () => {
    const counter = new Counter('c_total', 'help', []);
    expect(() => counter.inc({}, -1)).toThrow(/must be >= 0/);
    expect(() => counter.inc({}, Number.NaN)).toThrow(/must be >= 0/);
  });

  it('moves a gauge up and down and refuses a non-finite value', () => {
    const registry = new MetricsRegistry();
    const gauge: Gauge = registry.gauge('in_flight', 'Requests in flight.', ['method']);
    gauge.inc({ method: 'GET' });
    gauge.inc({ method: 'GET' });
    gauge.dec({ method: 'GET' });
    expect(gauge.value({ method: 'GET' })).toBe(1);
    gauge.set({ method: 'GET' }, 7);
    expect(registry.render()).toContain('in_flight{method="GET"} 7');
    expect(() => gauge.set({ method: 'GET' }, Number.POSITIVE_INFINITY)).toThrow(/finite/);
  });

  it('renders histogram buckets cumulatively, then +Inf, sum and count', () => {
    const registry = new MetricsRegistry();
    const histogram: Histogram = registry.histogram('t_seconds', 'Duration.', ['route'], [0.1, 1]);
    histogram.observe({ route: '/a' }, 0.05);
    histogram.observe({ route: '/a' }, 0.5);
    histogram.observe({ route: '/a' }, 5);
    expect(histogram.count({ route: '/a' })).toBe(3);
    const lines = registry.render().split('\n');
    expect(lines).toContain('t_seconds_bucket{route="/a",le="0.1"} 1');
    expect(lines).toContain('t_seconds_bucket{route="/a",le="1"} 2');
    expect(lines).toContain('t_seconds_bucket{route="/a",le="+Inf"} 3');
    expect(lines).toContain('t_seconds_sum{route="/a"} 5.55');
    expect(lines).toContain('t_seconds_count{route="/a"} 3');
    expect(lines).toContain('# TYPE t_seconds histogram');
  });

  it('rejects a bad observation and a bad bucket set', () => {
    const histogram = new Histogram('t_seconds', 'Duration.', [], [0.1]);
    expect(() => histogram.observe({}, -1)).toThrow(/negative/);
    expect(() => histogram.observe({}, Number.NaN)).toThrow(/negative/);
    expect(() => new Histogram('x', 'y', [], [])).toThrow(/positive and finite/);
    expect(() => new Histogram('x', 'y', [], [1, -1])).toThrow(/positive and finite/);
  });

  it('sorts buckets given out of order', () => {
    const histogram = new Histogram('t', 'h', [], [1, 0.1]);
    histogram.observe({}, 0.05);
    const out = histogram.render();
    expect(out.indexOf('le="0.1"')).toBeLessThan(out.indexOf('le="1"'));
    expect(DEFAULT_BUCKETS.length).toBeGreaterThan(3);
  });

  it('stops creating series at the cap and reports what it dropped', () => {
    const registry = new MetricsRegistry();
    const counter = registry.counter('c_total', 'help', ['id']);
    for (let i = 0; i <= MAX_SERIES_PER_FAMILY; i++) counter.inc({ id: String(i) });
    expect(counter.droppedSeries).toBe(1);
    const out = registry.render();
    expect(out).toContain(`metrics_label_series_dropped_total{family="c_total"} 1`);
    expect(out).not.toContain(`c_total{id="${MAX_SERIES_PER_FAMILY}"}`);
  });

  it('reads a collector at scrape time and survives one that throws', () => {
    const registry = new MetricsRegistry();
    let value = 3;
    registry.collector('queue_depth', 'Jobs waiting.', () => value);
    registry.collector('pool', 'Pool by state.', () => [
      { labels: { state: 'idle' }, value: 2 },
      { labels: { state: 'busy' }, value: 1 },
    ]);
    registry.collector('broken', 'Always fails.', () => {
      throw new Error('nope');
    });
    value = 9;
    const out = registry.render();
    expect(out).toContain('queue_depth 9');
    expect(out).toContain('pool{state="idle"} 2');
    expect(out).toContain('pool{state="busy"} 1');
    expect(out).toContain('# collector broken failed: nope');
    expect(() => registry.collector('queue_depth', 'again', () => 1)).toThrow(/duplicate/);
  });

  it('renders families in name order, so two scrapes can be compared', () => {
    const registry = new MetricsRegistry();
    registry.counter('z_total', 'z').inc();
    registry.gauge('a_value', 'a').set({}, 1);
    const out = registry.render();
    expect(out.indexOf('# HELP a_value')).toBeLessThan(out.indexOf('# HELP z_total'));
  });

  it('formats floats without noise but keeps a microsecond', () => {
    expect(formatValue(3)).toBe('3');
    expect(formatValue(0.1 + 0.2)).toBe('0.3');
    expect(formatValue(0.0000014)).toBe('0.000001');
  });
});
