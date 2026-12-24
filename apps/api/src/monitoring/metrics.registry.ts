/**
 * A small Prometheus exposition registry.
 *
 * The API does not take a metrics dependency: what a scrape needs is one text
 * format, and that format is small enough to own and test. Nothing here
 * invents a value. A series exists because a request, a query or a collector
 * observed something, and a family with no observation renders no samples.
 *
 * Two rules keep a scrape safe:
 *
 * 1. Label names are declared when the family is created, and a sample that
 *    carries an undeclared or missing label throws instead of silently
 *    producing a second, differently shaped series.
 * 2. A family stops creating series after MAX_SERIES_PER_FAMILY. Route labels
 *    are route patterns, not URLs, so cardinality is bounded by the code; the
 *    cap is what stops a mistake from becoming unbounded memory. What the cap
 *    dropped is visible in `metrics_label_series_dropped_total`.
 */

export type MetricType = 'counter' | 'gauge' | 'histogram';

export type Labels = Record<string, string>;

export interface Sample {
  labels: Labels;
  value: number;
}

/** Bucket boundaries in seconds: the classic Prometheus defaults. */
export const DEFAULT_BUCKETS = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10] as const;

export const MAX_SERIES_PER_FAMILY = 500;

/** `\`, `"` and a newline are the three characters the exposition format escapes. */
export function escapeLabelValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
}

function escapeHelp(help: string): string {
  return help.replace(/\\/g, '\\\\').replace(/\n/g, '\\n');
}

/** Keeps float noise out of the output without losing a microsecond. */
export function formatValue(value: number): string {
  if (Number.isInteger(value)) return String(value);
  return String(Math.round(value * 1e6) / 1e6);
}

function validate(labelNames: readonly string[], labels: Labels): void {
  for (const name of labelNames) {
    if (typeof labels[name] !== 'string')
      throw new Error(`metric requires label "${name}" (got ${JSON.stringify(labels)})`);
  }
  const unknown = Object.keys(labels).filter((k) => !labelNames.includes(k));
  if (unknown.length > 0)
    throw new Error(
      `unknown label(s) ${unknown.join(', ')} for a metric declared with ` +
        `${labelNames.join(', ') || 'no labels'}`,
    );
}

function keyOf(labelNames: readonly string[], labels: Labels): string {
  return labelNames.map((n) => `${n}=${labels[n]}`).join('\u0000');
}

function seriesSuffix(labelNames: readonly string[], labels: Labels): string {
  if (labelNames.length === 0) return '';
  const parts = labelNames.map((n) => `${n}="${escapeLabelValue(labels[n])}"`);
  return `{${parts.join(',')}}`;
}

abstract class Family {
  abstract readonly type: MetricType;
  protected readonly series = new Map<string, { labels: Labels; value: number }>();
  private dropped = 0;

  constructor(
    readonly name: string,
    readonly help: string,
    readonly labelNames: readonly string[],
  ) {}

  /** Series the cardinality cap refused to create. */
  get droppedSeries(): number {
    return this.dropped;
  }

  protected dropSeries(): void {
    this.dropped += 1;
  }

  protected slot(labels: Labels): { labels: Labels; value: number } | null {
    validate(this.labelNames, labels);
    const key = keyOf(this.labelNames, labels);
    const hit = this.series.get(key);
    if (hit) return hit;
    if (this.series.size >= MAX_SERIES_PER_FAMILY) {
      this.dropSeries();
      return null;
    }
    const created = { labels: { ...labels }, value: 0 };
    this.series.set(key, created);
    return created;
  }

  protected header(): string {
    return `# HELP ${this.name} ${escapeHelp(this.help)}\n# TYPE ${this.name} ${this.type}\n`;
  }

  abstract render(): string;
}

/** A monotonic count of events. */
export class Counter extends Family {
  readonly type = 'counter' as const;

  inc(labels: Labels = {}, by = 1): void {
    if (!Number.isFinite(by) || by < 0) throw new Error(`counter increment must be >= 0 (${by})`);
    const slot = this.slot(labels);
    if (slot) slot.value += by;
  }

  value(labels: Labels = {}): number {
    validate(this.labelNames, labels);
    return this.series.get(keyOf(this.labelNames, labels))?.value ?? 0;
  }

  render(): string {
    let out = this.header();
    for (const { labels, value } of this.series.values())
      out += `${this.name}${seriesSuffix(this.labelNames, labels)} ${formatValue(value)}\n`;
    return out;
  }
}

/** A value that goes up and down: connections in flight, pool size. */
export class Gauge extends Family {
  readonly type = 'gauge' as const;

  set(labels: Labels, value: number): void {
    if (!Number.isFinite(value)) throw new Error(`gauge value must be finite (${value})`);
    const slot = this.slot(labels);
    if (slot) slot.value = value;
  }

  inc(labels: Labels = {}, by = 1): void {
    const slot = this.slot(labels);
    if (slot) slot.value += by;
  }

  dec(labels: Labels = {}, by = 1): void {
    const slot = this.slot(labels);
    if (slot) slot.value -= by;
  }

  value(labels: Labels = {}): number {
    validate(this.labelNames, labels);
    return this.series.get(keyOf(this.labelNames, labels))?.value ?? 0;
  }

  render(): string {
    let out = this.header();
    for (const { labels, value } of this.series.values())
      out += `${this.name}${seriesSuffix(this.labelNames, labels)} ${formatValue(value)}\n`;
    return out;
  }
}

interface HistogramSeries {
  labels: Labels;
  /** Observations per bucket, not cumulative; cumulative is computed at render time. */
  counts: number[];
  sum: number;
  count: number;
}

/** A distribution of observed values, exported in the Prometheus bucket format. */
export class Histogram extends Family {
  readonly type = 'histogram' as const;
  private readonly buckets: readonly number[];
  private readonly distributions = new Map<string, HistogramSeries>();

  constructor(
    name: string,
    help: string,
    labelNames: readonly string[] = [],
    buckets: readonly number[] = DEFAULT_BUCKETS,
  ) {
    super(name, help, labelNames);
    const sorted = [...buckets].sort((a, b) => a - b);
    if (sorted.length === 0 || sorted.some((b) => !Number.isFinite(b) || b <= 0))
      throw new Error(`${name}: bucket boundaries must be positive and finite`);
    this.buckets = sorted;
  }

  observe(labels: Labels, value: number): void {
    if (!Number.isFinite(value) || value < 0)
      throw new Error(`${this.name} observed a non-finite or negative value (${value})`);
    validate(this.labelNames, labels);
    const key = keyOf(this.labelNames, labels);
    let entry = this.distributions.get(key);
    if (!entry) {
      if (this.distributions.size >= MAX_SERIES_PER_FAMILY) {
        this.dropSeries();
        return;
      }
      entry = { labels: { ...labels }, counts: this.buckets.map(() => 0), sum: 0, count: 0 };
      this.distributions.set(key, entry);
    }
    entry.count += 1;
    entry.sum += value;
    const index = this.buckets.findIndex((b) => value <= b);
    if (index >= 0) entry.counts[index] += 1;
  }

  /** Observation count, so a test can assert a request was recorded. */
  count(labels: Labels = {}): number {
    validate(this.labelNames, labels);
    return this.distributions.get(keyOf(this.labelNames, labels))?.count ?? 0;
  }

  render(): string {
    let out = this.header();
    for (const { labels, counts, sum, count } of this.distributions.values()) {
      let cumulative = 0;
      this.buckets.forEach((bucket, index) => {
        cumulative += counts[index];
        out +=
          `${this.name}_bucket` +
          seriesSuffix([...this.labelNames, 'le'], {
            ...labels,
            le: formatValue(bucket),
          }) +
          ` ${cumulative}\n`;
      });
      out +=
        `${this.name}_bucket` +
        seriesSuffix([...this.labelNames, 'le'], { ...labels, le: '+Inf' }) +
        ` ${count}\n`;
      out += `${this.name}_sum${seriesSuffix(this.labelNames, labels)} ${formatValue(sum)}\n`;
      out += `${this.name}_count${seriesSuffix(this.labelNames, labels)} ${count}\n`;
    }
    return out;
  }
}

interface Collector {
  name: string;
  help: string;
  type: 'gauge' | 'counter';
  collect: () => Sample[] | number;
}

/** The registry a controller renders and the middleware writes to. */
export class MetricsRegistry {
  private readonly families = new Map<string, Counter | Gauge | Histogram>();
  private readonly collectors = new Map<string, Collector>();

  counter(name: string, help: string, labelNames: readonly string[] = []): Counter {
    const family = new Counter(name, help, labelNames);
    this.add(name, family);
    return family;
  }

  gauge(name: string, help: string, labelNames: readonly string[] = []): Gauge {
    const family = new Gauge(name, help, labelNames);
    this.add(name, family);
    return family;
  }

  histogram(
    name: string,
    help: string,
    labelNames: readonly string[] = [],
    buckets: readonly number[] = DEFAULT_BUCKETS,
  ): Histogram {
    const family = new Histogram(name, help, labelNames, buckets);
    this.add(name, family);
    return family;
  }

  /**
   * A family whose samples are read at scrape time, for state that lives
   * somewhere else: the connection pool, the process, the filesystem.
   */
  collector(
    name: string,
    help: string,
    collect: () => Sample[] | number,
    type: 'gauge' | 'counter' = 'gauge',
  ): void {
    if (this.families.has(name) || this.collectors.has(name))
      throw new Error(`duplicate metric ${name}`);
    this.collectors.set(name, { name, help, type, collect });
  }

  private add(name: string, family: Counter | Gauge | Histogram): void {
    if (this.families.has(name) || this.collectors.has(name))
      throw new Error(`duplicate metric ${name}`);
    this.families.set(name, family);
  }

  /** The whole scrape body, families in name order so two scrapes are comparable. */
  render(): string {
    const blocks: string[] = [];
    for (const name of [...this.families.keys()].sort())
      blocks.push(this.families.get(name)!.render());
    for (const name of [...this.collectors.keys()].sort())
      blocks.push(this.renderCollector(this.collectors.get(name)!));
    const dropped = [...this.families.values()].filter((f) => f.droppedSeries > 0);
    if (dropped.length > 0) {
      let block =
        '# HELP metrics_label_series_dropped_total Series refused by the per-family ' +
        'cardinality cap, so a runaway label is visible instead of silent.\n' +
        '# TYPE metrics_label_series_dropped_total counter\n';
      for (const family of dropped)
        block += `metrics_label_series_dropped_total{family="${escapeLabelValue(family.name)}"} ${family.droppedSeries}\n`;
      blocks.push(block);
    }
    return blocks.join('');
  }

  private renderCollector(collector: Collector): string {
    let block = `# HELP ${collector.name} ${escapeHelp(collector.help)}\n# TYPE ${collector.name} ${collector.type}\n`;
    try {
      const samples = collector.collect();
      const list = typeof samples === 'number' ? [{ labels: {}, value: samples }] : samples;
      for (const sample of list)
        block += `${collector.name}${seriesSuffix(Object.keys(sample.labels), sample.labels)} ${formatValue(sample.value)}\n`;
    } catch (err) {
      // A collector that fails must not break the scrape: the failure is the
      // information, exported as a marker series.
      block += `# collector ${collector.name} failed: ${escapeHelp(
        err instanceof Error ? err.message : String(err),
      )}\n`;
    }
    return block;
  }
}
