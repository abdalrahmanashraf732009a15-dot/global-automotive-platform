/**
 * Monitoring and alerting for the API: the deep health check, the Prometheus
 * scrape, the metrics every request and every database pool feeds, and the
 * error tracker.
 *
 * One module owns all of it so the wiring is visible in one place: the
 * registry is a single provider (so the middleware, the controllers and the
 * error tracker all write to the same numbers), the HTTP middleware is applied
 * to every route, and the pool/process collectors are registered once at init.
 */
import {
  Inject,
  MiddlewareConsumer,
  Module,
  NestModule,
  OnModuleInit,
  RequestMethod,
} from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../config/env';
import { Db } from '../db/db.module';
import { registerRuntimeCollectors } from './collectors';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';
import { MetricsController } from './metrics.controller';
import { MetricsMiddleware } from './metrics.middleware';
import { MetricsRegistry } from './metrics.registry';

@Module({
  controllers: [HealthController, MetricsController],
  providers: [MetricsRegistry, HealthService],
  exports: [MetricsRegistry],
})
export class MonitoringModule implements NestModule, OnModuleInit {
  constructor(
    private readonly metrics: MetricsRegistry,
    private readonly db: Db,
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
  ) {}

  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(MetricsMiddleware).forRoutes({ path: '{*splat}', method: RequestMethod.ALL });
  }

  onModuleInit(): void {
    registerRuntimeCollectors(this.metrics, this.db, this.cfg);
  }
}
