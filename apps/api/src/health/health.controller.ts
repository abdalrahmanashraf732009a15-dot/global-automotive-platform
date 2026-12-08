import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { ApiOkResponse, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Client } from 'pg';
import { ApiErrors } from '../common/error-response';
import { APP_CONFIG, AppConfig } from '../config/env';

class HealthResponse {
  @ApiProperty({ enum: ['ok'] }) status!: 'ok';
  @ApiProperty({ enum: ['up'] }) database!: 'up';
  @ApiProperty({ description: 'Git sha of the running build' }) build!: string;
  @ApiProperty() uptimeSeconds!: number;
}

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(@Inject(APP_CONFIG) private readonly cfg: AppConfig) {}

  /**
   * The liveness probe opens its own connection instead of borrowing from the pool that
   * serves traffic. Sharing that pool made the probe queue behind ten busy requests and
   * report nothing at all: with a table locked, /health and ordinary requests both hung
   * until the client gave up. A probe that cannot answer while the application is slow is
   * not a probe. Both timeouts are short on purpose: a probe must decide quickly.
   */
  private async ping(): Promise<void> {
    const client = new Client({
      connectionString: this.cfg.databaseUrl,
      connectionTimeoutMillis: 2_000,
      statement_timeout: 2_000,
    });
    try {
      await client.connect();
      await client.query('SELECT 1');
    } finally {
      await client.end().catch(() => undefined);
    }
  }

  @Get()
  @ApiOkResponse({ type: HealthResponse, description: 'Liveness, database ping and build sha' })
  @ApiErrors(503)
  async check(): Promise<HealthResponse> {
    try {
      await this.ping();
    } catch {
      throw new ServiceUnavailableException({
        code: 'DATABASE_DOWN',
        message: 'Database is not reachable',
      });
    }
    return {
      status: 'ok',
      database: 'up',
      build: this.cfg.buildSha,
      uptimeSeconds: Math.round(process.uptime()),
    };
  }
}
