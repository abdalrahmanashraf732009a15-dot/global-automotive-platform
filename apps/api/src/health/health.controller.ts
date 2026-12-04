import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { ApiOkResponse, ApiProperty, ApiTags } from '@nestjs/swagger';
import { ApiErrors } from '../common/error-response';
import { APP_CONFIG, AppConfig } from '../config/env';
import { Db } from '../db/db.module';

class HealthResponse {
  @ApiProperty({ enum: ['ok'] }) status!: 'ok';
  @ApiProperty({ enum: ['up'] }) database!: 'up';
  @ApiProperty({ description: 'Git sha of the running build' }) build!: string;
  @ApiProperty() uptimeSeconds!: number;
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
  @ApiErrors(503)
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
