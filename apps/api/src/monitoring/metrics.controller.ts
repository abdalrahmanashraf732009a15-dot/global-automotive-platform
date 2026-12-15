/**
 * The scrape endpoint.
 *
 * Deliberately outside the OpenAPI document: its body is the Prometheus text
 * exposition format, not JSON, so a JSON contract test would only be able to
 * describe it wrongly. It carries no personal data and no secrets, and it is
 * the one route that is exempt from the rate limiter: a scrape that answered
 * 429 would make Prometheus mark a healthy API as down.
 */
import { Controller, Get, Header } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { MetricsRegistry } from './metrics.registry';

@ApiExcludeController()
@SkipThrottle()
@Controller('metrics')
export class MetricsController {
  constructor(private readonly registry: MetricsRegistry) {}

  @Get()
  @Header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
  @Header('Cache-Control', 'no-store')
  scrape(): string {
    return this.registry.render();
  }
}
