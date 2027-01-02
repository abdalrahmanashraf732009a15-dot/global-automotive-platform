import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiOkResponse, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { ApiErrors } from '../common/error-response';
import { HealthService } from './health.service';

class HealthCheckDto {
  @ApiProperty({ enum: ['database', 'migrations', 'redis', 'media_storage'] })
  name!: string;

  @ApiProperty({ enum: ['up', 'down', 'skipped'] })
  status!: 'up' | 'down' | 'skipped';

  @ApiProperty({ description: 'How long the probe itself took, in milliseconds' })
  durationMs!: number;

  @ApiPropertyOptional({ description: 'What was observed, scrubbed of anything personal' })
  detail?: string;
}

class HealthResponse {
  @ApiProperty({ enum: ['ok', 'degraded'], description: 'degraded: a non-critical check failed' })
  status!: 'ok' | 'degraded';

  @ApiProperty({ enum: ['up', 'down'] })
  database!: 'up' | 'down';

  @ApiProperty({ description: 'Git sha of the running build' })
  build!: string;

  @ApiProperty() uptimeSeconds!: number;

  @ApiProperty({ format: 'date-time' }) timestamp!: string;

  @ApiProperty({ type: [HealthCheckDto], description: 'One entry per dependency, timed' })
  checks!: HealthCheckDto[];
}

class LivenessResponse {
  @ApiProperty({ enum: ['ok'], description: 'The process is up and serving requests' })
  status!: 'ok';

  @ApiProperty() uptimeSeconds!: number;
}

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  /**
   * Readiness: every dependency probed now. 503 when the database is down
   * or the applied migrations do not match this build — serving traffic on
   * the wrong schema is not ready, however alive the process is.
   */
  @Get()
  @ApiOkResponse({
    type: HealthResponse,
    description: 'Deep check: database, migrations, rate-limit store, media storage',
  })
  @ApiErrors(503)
  async check(): Promise<HealthResponse> {
    const report = await this.health.run();
    if (report.database === 'down')
      throw new ServiceUnavailableException({
        code: 'DATABASE_DOWN',
        message: 'Database is not reachable',
      });
    if (report.checks.some((check) => check.name === 'migrations' && check.status === 'down'))
      throw new ServiceUnavailableException({
        code: 'MIGRATIONS_MISMATCH',
        message: 'Applied migrations do not match this build',
      });
    return report;
  }

  /** Liveness only: no dependency is touched, so a probe cannot fail on one. */
  @Get('live')
  @ApiOkResponse({ type: LivenessResponse, description: 'Liveness: the process answers' })
  live(): LivenessResponse {
    return { status: 'ok', uptimeSeconds: Math.round(process.uptime()) };
  }
}
