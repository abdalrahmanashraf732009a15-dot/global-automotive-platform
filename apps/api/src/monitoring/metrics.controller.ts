/**
 * The scrape endpoint.
 *
 * Deliberately outside the OpenAPI document: its body is the Prometheus text
 * exposition format, not JSON, so a JSON contract test would only be able to
 * describe it wrongly. It carries no personal data and no secrets, and it is
 * the one route that is exempt from the rate limiter: a scrape that answered
 * 429 would make Prometheus mark a healthy API as down.
 */
import { Controller, Get, Header, Inject, Req, UnauthorizedException } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import { APP_CONFIG, AppConfig } from '../config/env';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { MetricsRegistry } from './metrics.registry';

@ApiExcludeController()
@SkipThrottle()
@Controller('metrics')
export class MetricsController {
  constructor(
    private readonly registry: MetricsRegistry,
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
  ) {}

  @Get()
  @Header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
  @Header('Cache-Control', 'no-store')
  scrape(@Req() req: { headers: Record<string, string | string[] | undefined> }): string {
    /* When METRICS_SCRAPE_TOKEN is set the scrape requires it as a bearer
       token. Unset keeps the open scrape path only for local development;
       every production runtime (including one declared private), preview
       and public phase fails closed instead of exposing metrics because an
       operator forgot the token. Comparison is constant-time. */
    const expected = this.cfg.metricsScrapeToken;
    if (
      !expected &&
      (this.cfg.productionRuntime || this.cfg.phase === 'public' || this.cfg.phase === 'preview')
    ) {
      throw new UnauthorizedException({
        code: 'METRICS_UNAUTHORIZED',
        message: 'metrics scrape token required outside local development',
      });
    }
    if (expected) {
      const header = req.headers.authorization;
      const presented =
        typeof header === 'string' && header.startsWith('Bearer ') ? header.slice(7) : '';
      const a = Buffer.from(presented);
      const b = Buffer.from(expected);
      if (a.length !== b.length || !timingSafeEqual(a, b)) {
        throw new UnauthorizedException({
          code: 'METRICS_UNAUTHORIZED',
          message: 'metrics scrape token required',
        });
      }
    }
    return this.registry.render();
  }
}
