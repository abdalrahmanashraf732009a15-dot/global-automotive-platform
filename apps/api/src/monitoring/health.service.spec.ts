import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Redis from 'ioredis';
import type { AppConfig } from '../config/env';
import type { Db } from '../db/db.module';
import { HealthService } from './health.service';
import { MetricsRegistry } from './metrics.registry';

/** A migrations directory with `count` files, shaped like packages/db/migrations. */
function migrationsDirWith(count: number): string {
  const dir = mkdtempSync(join(tmpdir(), 'gap-migrations-'));
  for (let i = 1; i <= count; i++)
    writeFileSync(join(dir, `${String(i).padStart(4, '0')}_migration.sql`), '-- up\n');
  return dir;
}

function cfg(mediaDir: string, over: Partial<AppConfig> = {}): AppConfig {
  return {
    mediaDir,
    buildSha: 'sha-test',
    expectedMigrations: null,
    migrationsDir: migrationsDirWith(2),
    ...over,
  } as unknown as AppConfig;
}

interface FakeDb {
  db: Db;
  failWith: (error: Error | null) => void;
  queries: string[];
}

function fakeDb(applied: number | string[] = 2): FakeDb {
  let failure: Error | null = null;
  const queries: string[] = [];
  const db = {
    query: async (sql: string) => {
      queries.push(sql);
      if (failure) throw failure;
      if (sql.includes('pgmigrations'))
        return (
          Array.isArray(applied)
            ? applied
            : Array.from(
                { length: applied },
                (_, i) => `${String(i + 1).padStart(4, '0')}_migration`,
              )
        ).map((name) => ({ name }));
      return [{ '?column?': 1 }];
    },
    pool: { totalCount: 2, idleCount: 1, waitingCount: 0, options: { max: 10 } },
  } as unknown as Db;
  return { db, failWith: (e) => (failure = e), queries };
}

function service(
  options: { redis?: Redis | null; mediaDir?: string; applied?: number | string[] } = {},
) {
  const mediaDir = options.mediaDir ?? mkdtempSync(join(tmpdir(), 'gap-health-'));
  const fake = fakeDb(options.applied ?? 2);
  const metrics = new MetricsRegistry();
  return {
    fake,
    metrics,
    health: new HealthService(fake.db, cfg(mediaDir), metrics, options.redis ?? null),
  };
}

describe('HealthService', () => {
  it('reports what it observed, with a timing per dependency', async () => {
    const { health, metrics } = service();
    const report = await health.run();
    expect(report).toMatchObject({
      status: 'ok',
      database: 'up',
      build: 'sha-test',
    });
    expect(report.uptimeSeconds).toBeGreaterThanOrEqual(0);
    expect(Date.parse(report.timestamp)).not.toBeNaN();
    const byName = Object.fromEntries(report.checks.map((c) => [c.name, c]));
    expect(byName.database).toMatchObject({ status: 'up' });
    expect(byName.database.detail).toContain('pool 2/10');
    expect(byName.migrations).toMatchObject({
      status: 'up',
      detail: 'migrations: 2 applied, 2 expected',
    });
    expect(byName.redis).toMatchObject({ status: 'skipped' });
    expect(byName.media_storage.status).toBe('up');
    for (const check of report.checks) expect(check.durationMs).toBeGreaterThanOrEqual(0);

    const scrape = metrics.render();
    expect(scrape).toContain('health_check_status{check="database"} 1');
    expect(scrape).toContain('health_check_status{check="media_storage"} 1');
    // A dependency the deployment does not have exports no status series, so an
    // alert on it cannot fire.
    expect(scrape).not.toContain('health_check_status{check="redis"}');
    expect(scrape).toContain('health_checks_total{check="redis",status="skipped"} 1');
  });

  it('fails the migrations check when the database has fewer than this build ships', async () => {
    const { health, metrics } = service({ applied: 1 });
    const report = await health.run();
    expect(report.status).toBe('degraded');
    expect(report.database).toBe('up');
    expect(report.checks.find((c) => c.name === 'migrations')).toMatchObject({
      status: 'down',
      detail: 'migrations: 1 applied, 2 expected; missing 0002_migration',
    });
    expect(metrics.render()).toContain('health_check_status{check="migrations"} 0');
  });

  it('fails when the applied count matches but the migration set differs', async () => {
    const { health } = service({ applied: ['0001_migration', '9999_other'] });
    const report = await health.run();
    const migrations = report.checks.find((c) => c.name === 'migrations');
    expect(migrations?.status).toBe('down');
    expect(migrations?.detail).toContain('missing 0002_migration');
    expect(migrations?.detail).toContain('unexpected 9999_other');
  });

  it('counts the migration files this build ships', async () => {
    const mediaDir = mkdtempSync(join(tmpdir(), 'gap-health-'));
    const fake = fakeDb(3);
    const health = new HealthService(
      fake.db,
      cfg(mediaDir, { migrationsDir: migrationsDirWith(3) }),
      new MetricsRegistry(),
      null,
    );
    const migrations = (await health.run()).checks.find((c) => c.name === 'migrations');
    expect(migrations).toMatchObject({ status: 'up', detail: 'migrations: 3 applied, 3 expected' });
  });

  it('does not let MIGRATIONS_EXPECTED bypass the shipped migration names', async () => {
    const mediaDir = mkdtempSync(join(tmpdir(), 'gap-health-'));
    const fake = fakeDb(['0001_migration', '9999_other']);
    const health = new HealthService(
      fake.db,
      cfg(mediaDir, { migrationsDir: migrationsDirWith(2), expectedMigrations: 2 }),
      new MetricsRegistry(),
      null,
    );
    const migrations = (await health.run()).checks.find((c) => c.name === 'migrations');
    expect(migrations?.status).toBe('down');
    expect(migrations?.detail).toContain('missing 0002_migration');
    expect(migrations?.detail).toContain('unexpected 9999_other');
  });

  it('fails closed when the shipped migration set cannot be read', async () => {
    const mediaDir = mkdtempSync(join(tmpdir(), 'gap-health-'));
    const fake = fakeDb(4);
    const health = new HealthService(
      fake.db,
      cfg(mediaDir, {
        migrationsDir: join(tmpdir(), 'gap-no-such-migrations-dir'),
        expectedMigrations: 4,
      }),
      new MetricsRegistry(),
      null,
    );
    const report = await health.run();
    expect(report.checks.find((c) => c.name === 'migrations')).toMatchObject({
      status: 'down',
      detail: 'migrations: 4 applied, shipped migration set unreadable; readiness unknown',
    });
    expect(report.status).toBe('degraded');
  });

  it('marks the database down and nothing else as the failure', async () => {
    const { health, fake, metrics } = service();
    fake.failWith(new Error('connect ECONNREFUSED 127.0.0.1:5432'));
    const report = await health.run();
    expect(report.status).toBe('degraded');
    expect(report.database).toBe('down');
    const database = report.checks.find((c) => c.name === 'database');
    expect(database?.status).toBe('down');
    // The address is personal data by the same rule as any other client address.
    expect(database?.detail).toContain('[ip]');
    expect(metrics.render()).toContain('health_check_status{check="database"} 0');
  });

  it('reports a configured Redis by its state and by a real PING', async () => {
    const ping = jest.fn().mockResolvedValue('PONG');
    const ready = { status: 'ready', ping } as unknown as Redis;
    const up = await service({ redis: ready }).health.run();
    expect(up.checks.find((c) => c.name === 'redis')).toMatchObject({
      status: 'up',
      detail: 'redis ready',
    });
    expect(ping).toHaveBeenCalledTimes(1);

    const connecting = { status: 'connecting', ping } as unknown as Redis;
    const down = await service({ redis: connecting }).health.run();
    expect(down.checks.find((c) => c.name === 'redis')).toMatchObject({
      status: 'down',
      detail: 'redis client is connecting',
    });
    expect(down.status).toBe('degraded');
  });

  it('reports an unwritable media directory as degraded, not as down', async () => {
    const { health } = service({ mediaDir: join(tmpdir(), 'gap-health-does-not-exist-xyz') });
    const report = await health.run();
    expect(report.status).toBe('degraded');
    expect(report.database).toBe('up');
    expect(report.checks.find((c) => c.name === 'media_storage')?.status).toBe('down');
  });

  it('gives up on a dependency that does not answer instead of hanging', async () => {
    const fake = fakeDb();
    const db = {
      query: () => new Promise(() => undefined),
      pool: { totalCount: 0, idleCount: 0, waitingCount: 0, options: { max: 10 } },
    } as unknown as Db;
    const health = new HealthService(
      db,
      cfg(mkdtempSync(join(tmpdir(), 'gap-health-'))),
      new MetricsRegistry(),
      null,
    );
    const report = await health.run();
    expect(report.database).toBe('down');
    expect(report.checks.find((c) => c.name === 'database')?.detail).toContain(
      'did not answer within',
    );
    expect(fake.queries).toEqual([]);
  }, 15_000);
});
