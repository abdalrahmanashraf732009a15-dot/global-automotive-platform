/**
 * The families whose value is read from somewhere else at scrape time: the
 * connection pool, the process. Registered once when the module initialises,
 * and exported so the alert-rule contract test can build the same scrape the
 * API serves and prove the rules point at metrics that exist.
 */
import type { AppConfig } from '../config/env';
import type { Db } from '../db/db.module';
import type { MetricsRegistry } from './metrics.registry';

export function registerRuntimeCollectors(metrics: MetricsRegistry, db: Db, cfg: AppConfig): void {
  metrics.collector('app_info', 'Build and runtime identity of this API process.', () => [
    {
      labels: {
        build: cfg.buildSha,
        node: process.version,
        env: process.env.NODE_ENV ?? 'development',
      },
      value: 1,
    },
  ]);
  metrics.collector('process_uptime_seconds', 'Seconds since this process started.', () =>
    process.uptime(),
  );
  metrics.collector(
    'process_resident_memory_bytes',
    'Resident memory of this process, in bytes.',
    () => process.memoryUsage().rss,
  );
  metrics.collector(
    'nodejs_heap_used_bytes',
    'V8 heap in use, in bytes.',
    () => process.memoryUsage().heapUsed,
  );
  metrics.collector(
    'db_pool_connections',
    'Database pool connections by state, read from the pool at scrape time.',
    () => [
      { labels: { state: 'total' }, value: db.pool.totalCount },
      { labels: { state: 'idle' }, value: db.pool.idleCount },
      { labels: { state: 'waiting' }, value: db.pool.waitingCount },
    ],
  );
  metrics.collector(
    'db_pool_max_connections',
    'Configured maximum size of the database pool.',
    () => db.pool.options.max ?? 0,
  );
}
