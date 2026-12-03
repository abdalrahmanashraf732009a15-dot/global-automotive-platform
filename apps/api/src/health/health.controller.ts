import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { APP_CONFIG, AppConfig } from '../config/env';
import { Db } from '../db/db.module';

class HealthResponse {
  status!: 'ok';
  database!: 'up';
  build!: string;
  uptimeSeconds!: number;
}

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly db: Db,
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
  ) {}

  @Get()
  @ApiOkResponse({ type: HealthResponse, description: 'Liveness, database ping and build sha' })
  async check(): Promise<HealthResponse> {
    try {
      await this.db.query('SELECT 1');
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
