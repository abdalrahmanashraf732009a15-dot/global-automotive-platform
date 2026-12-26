/**
 * The deep health check.
 *
 * It answers with what it observed just now, never with a constant: a query it
 * actually ran against the database, the number of migrations that database
 * reports, a real PING to the rate-limit store when one is configured, and a
 * write-permission probe on the media directory. Every check is timed, so the
 * answer is also evidence of how slow the dependency was.
 *
 * Only the database is critical, because it is the one dependency the API
 * cannot answer anything from: when it fails the route returns 503 in the
 * documented error shape, exactly as it did before this work. The other checks
 * are reported as `degraded`, and the same information is exported to
 * `/metrics` as `health_check_status{check=...}`, which is what an alert
 * watches. A check that is not configured (no REDIS_URL) is `skipped` and
 * exports no status series, so an alert cannot fire on a dependency the
 * deployment does not have.
 */
import { Inject, Injectable, Optional } from '@nestjs/common';
import { constants, readdirSync } from 'node:fs';
import { access } from 'node:fs/promises';
import type Redis from 'ioredis';
import { RATE_LIMIT_REDIS } from '../common/throttle/redis-token';
import { APP_CONFIG, AppConfig } from '../config/env';
import { Db } from '../db/db.module';
import type { Counter, Gauge } from './metrics.registry';
import { MetricsRegistry } from './metrics.registry';
import { scrubText } from './pii';

export type CheckStatus = 'up' | 'down' | 'skipped';

export interface HealthCheck {
  name: string;
  status: CheckStatus;
  durationMs: number;
  detail?: string;
}

export interface HealthReport {
  status: 'ok' | 'degraded';
  /** The dependencies the catalogue cannot be served without: database and migrations. */
  core: 'up' | 'down';
  database: 'up' | 'down';
  build: string;
  uptimeSeconds: number;
  timestamp: string;
  checks: HealthCheck[];
}

/** A dependency the deployment does not configure: reported, not failed. */
class SkippedCheck extends Error {}

const CHECK_TIMEOUT_MS = 2000;
const DETAIL_MAX = 160;

const MIGRATION_FILE = /^\d{4}_.+\.sql$/;

@Injectable()
export class HealthService {
  private readonly checks: Counter;
  private readonly statuses: Gauge;

  constructor(
    private readonly db: Db,
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
    metrics: MetricsRegistry,
    @Optional() @Inject(RATE_LIMIT_REDIS) private readonly redis: Redis | null = null,
  ) {
    this.checks = metrics.counter(
      'health_checks_total',
      'Deep health checks run, by check name and result.',
      ['check', 'status'],
    );
    this.statuses = metrics.gauge(
      'health_check_status',
      'Last result of each deep health check: 1 up, 0 down. A skipped check exports no series.',
      ['check'],
    );
  }

  async run(): Promise<HealthReport> {
    const checks = [
      await this.check('database', () => this.databaseDetail()),
      await this.check('migrations', () => this.migrationsDetail()),
      await this.check('redis', () => this.redisDetail()),
      await this.check('media_storage', () => this.mediaDetail()),
    ];
    const databaseDown = checks.some((c) => c.name === 'database' && c.status === 'down');
    /* Core is what nothing can be answered without. The rest are reported, exported to metrics
       and left out of this line, so a deployment with uploads off is core up and degraded, not
       an unexplained failure. */
    const coreDown = checks.some(
      (c) => (c.name === 'database' || c.name === 'migrations') && c.status === 'down',
    );
    return {
      status: checks.some((c) => c.status === 'down') ? 'degraded' : 'ok',
      core: coreDown ? 'down' : 'up',
      database: databaseDown ? 'down' : 'up',
      build: this.cfg.buildSha,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      checks,
    };
  }

  private async check(name: string, probe: () => Promise<string>): Promise<HealthCheck> {
    const started = process.hrtime.bigint();
    try {
      const detail = await withTimeout(probe(), CHECK_TIMEOUT_MS, name);
      this.record(name, 'up');
      return { name, status: 'up', durationMs: elapsedMs(started), detail: trim(detail) };
    } catch (error) {
      const skipped = error instanceof SkippedCheck;
      const status: CheckStatus = skipped ? 'skipped' : 'down';
      this.record(name, status);
      return {
        name,
        status,
        durationMs: elapsedMs(started),
        detail: trim(error instanceof Error ? error.message : String(error)),
      };
    }
  }

  private record(name: string, status: CheckStatus): void {
    this.checks.inc({ check: name, status });
    if (status !== 'skipped') this.statuses.set({ check: name }, status === 'up' ? 1 : 0);
  }

  /** The one dependency nothing can be answered without. */
  private async databaseDetail(): Promise<string> {
    await this.db.query('SELECT 1');
    const pool = this.db.pool;
    return `pool ${pool.totalCount}/${pool.options.max} connections, ${pool.waitingCount} waiting`;
  }

  /**
   * Whether the schema this build expects is actually applied.
   *
   * A count on its own proves nothing: a database missing three migrations
   * still answers `SELECT 1` and still has rows in pgmigrations. So the number
   * applied is compared with the number this build ships, and a difference is
   * a failed check rather than a number nobody looks at.
   */
  private async migrationsDetail(): Promise<string> {
    const rows = await this.db.query<{ applied: number }>(
      'SELECT count(*)::int AS applied FROM pgmigrations',
    );
    const applied = rows[0].applied;
    const expected = this.expectedMigrations();
    if (expected === null)
      throw new SkippedCheck(
        `migrations: ${applied} applied, no expected count (set MIGRATIONS_EXPECTED)`,
      );
    if (applied !== expected)
      throw new Error(`migrations: ${applied} applied, ${expected} expected`);
    return `migrations: ${applied} applied, ${expected} expected`;
  }

  /** MIGRATIONS_EXPECTED when set, otherwise the migration files this build has. */
  private expectedMigrations(): number | null {
    const configured = this.cfg.expectedMigrations;
    if (typeof configured === 'number' && configured > 0) return configured;
    try {
      const files = readdirSync(this.cfg.migrationsDir).filter((name) => MIGRATION_FILE.test(name));
      return files.length > 0 ? files.length : null;
    } catch {
      return null;
    }
  }

  /** The rate-limit store, only when the deployment has one. */
  private async redisDetail(): Promise<string> {
    if (!this.redis) throw new SkippedCheck('REDIS_URL is not set: in-memory rate limit store');
    if (this.redis.status !== 'ready') throw new Error(`redis client is ${this.redis.status}`);
    await this.redis.ping();
    return `redis ${this.redis.status}`;
  }

  /**
   * Uploads fail loudly when this is wrong, so it is worth answering - but the catalogue is
   * served without it. A deployment that never sets MEDIA_DIR has no media directory and no
   * uploads, and calling that "down" reported a degraded service for a dependency it does not
   * have. The distinction is the one the rate-limit store already makes: not configured is
   * `skipped`, configured and unusable is `down`, so a typo in a real MEDIA_DIR still shows.
   */
  private async mediaDetail(): Promise<string> {
    if (!process.env.MEDIA_DIR) {
      throw new SkippedCheck('MEDIA_DIR is not set: uploads disabled');
    }
    await access(this.cfg.mediaDir, constants.W_OK);
    return `writable: ${this.cfg.mediaDir}`;
  }
}

function elapsedMs(started: bigint): number {
  return Math.round((Number(process.hrtime.bigint() - started) / 1e6) * 100) / 100;
}

function trim(detail: string): string {
  const clean = scrubText(detail);
  return clean.length > DETAIL_MAX ? `${clean.slice(0, DETAIL_MAX)}…` : clean;
}

async function withTimeout<T>(promise: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error(`${what} did not answer within ${ms} ms`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
