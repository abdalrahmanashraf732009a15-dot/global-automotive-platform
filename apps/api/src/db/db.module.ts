import { Global, Inject, Injectable, Module, OnApplicationShutdown } from '@nestjs/common';
import { Pool, QueryResultRow } from 'pg';
import { APP_CONFIG, AppConfig } from '../config/env';
import { buildLogger } from '../common/logger';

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
    return (await this.pool.query<T>(sql, params)).rows;
  }
  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}

@Global()
@Module({ providers: [Db], exports: [Db] })
export class DbModule {}
