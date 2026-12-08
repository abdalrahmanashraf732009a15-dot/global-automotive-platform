import {
  Global,
  Inject,
  Injectable,
  Module,
  OnApplicationShutdown,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Pool, QueryResultRow } from 'pg';
import { APP_CONFIG, AppConfig } from '../config/env';
import { buildLogger } from '../common/logger';

/* Errors that mean "the database is not available right now" rather than "this code is
   wrong": a statement cancelled by statement_timeout, an administrator or crash shutdown,
   a refused or timed-out connection, too many connections. They are answered with 503 so a
   dependency failure does not read like a bug in the code, and they are logged so an
   outage reaches monitoring instead of hiding behind a generic 500. */
const UNAVAILABLE_CODES = new Set([
  '57014', // query_canceled, what statement_timeout raises
  '57P01', // admin_shutdown
  '57P02', // crash_shutdown
  '57P03', // cannot_connect_now
  '53300', // too_many_connections
  '08000', // connection_exception
  '08001', // sqlclient_unable_to_establish_sqlconnection
  '08003', // connection_does_not_exist
  '08006', // connection_failure
  'ECONNREFUSED',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EHOSTUNREACH',
]);

function databaseUnavailable(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const e = err as { code?: unknown; message?: unknown };
  if (typeof e.code === 'string' && UNAVAILABLE_CODES.has(e.code)) return true;
  const message = typeof e.message === 'string' ? e.message : '';
  return /timeout exceeded when trying to connect|Connection terminated|connection timeout/i.test(
    message,
  );
}

@Injectable()
export class Db implements OnApplicationShutdown {
  readonly pool: Pool;
  private readonly log = buildLogger(process.env.LOG_LEVEL ?? 'info');
  constructor(@Inject(APP_CONFIG) cfg: AppConfig) {
    /* Timeouts are the difference between one slow query and an API that stops answering.
       With none set, a lock on a single table made every request wait on the ten pool
       connections until the client gave up, and the health probe waited with them.
       statement_timeout ends the query in the database, query_timeout ends the wait in the
       client, connectionTimeoutMillis stops a request queueing for a free connection for
       ever, and idle_in_transaction_session_timeout frees a connection whose transaction
       was abandoned. */
    this.pool = new Pool({
      connectionString: cfg.databaseUrl,
      max: 10,
      connectionTimeoutMillis: 5_000,
      statement_timeout: 8_000,
      query_timeout: 9_000,
      idle_in_transaction_session_timeout: 10_000,
    });
    /* An idle client that dies (server restart, an administrator terminating the backend,
       a network drop) emits 'error' on the pool, not on a query. Without a listener Node
       treats that as an uncaught exception and the whole API exits: a database restart
       took the process down and every request afterwards returned nothing. Log it, let the
       pool discard the dead client, and keep serving. A client error during a query still
       reaches the caller as a rejected promise, so a real failure is still visible. */
    this.pool.on('error', (err: Error) => {
      this.log.error(
        { event: 'db_pool_error', error: err.message },
        'idle database client failed; pool kept alive',
      );
    });
  }
  async query<T extends QueryResultRow = QueryResultRow>(
    sql: string,
    params: unknown[] = [],
  ): Promise<T[]> {
    try {
      return (await this.pool.query<T>(sql, params)).rows;
    } catch (err) {
      if (!databaseUnavailable(err)) throw err;
      const e = err as { code?: string; message?: string };
      this.log.error(
        { event: 'db_unavailable', code: e.code ?? null, error: e.message ?? String(err) },
        'database unavailable; answering 503',
      );
      throw new ServiceUnavailableException({
        code: 'DATABASE_UNAVAILABLE',
        message: 'The database is not reachable right now',
      });
    }
  }
  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}

@Global()
@Module({ providers: [Db], exports: [Db] })
export class DbModule {}
