import { Body, Controller, Get, HttpCode, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ANALYTICS_THROTTLE } from '../config/analytics-throttle';
import { ApiErrors } from '../common/error-response';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../common/roles.decorator';
import { RolesGuard } from '../common/roles.guard';
import {
  AnalyticsBatchDto,
  AnalyticsIngestResponse,
  AnalyticsReportQuery,
  AnalyticsReportResponse,
} from './analytics.dto';
import { AnalyticsService } from './analytics.service';

/**
 * Phase K measurement endpoints.
 *
 * POST /analytics/events is the only unauthenticated write in the API, and it is the
 * narrowest one it can be: a closed event vocabulary, a closed property set per event,
 * no identifier of a person, and a rate limit. It cannot read anything back.
 *
 * GET /analytics/report is admin-only and returns aggregates, never rows.
 */
@ApiTags('analytics')
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @ApiResponse({ status: 202, type: AnalyticsIngestResponse, description: 'Batch accepted' })
  @ApiErrors(400, 429)
  @Post('events')
  @HttpCode(202)
  @Throttle({ default: ANALYTICS_THROTTLE })
  ingest(@Body() batch: AnalyticsBatchDto): Promise<AnalyticsIngestResponse> {
    return this.analytics.ingest(batch.events);
  }

  @ApiBearerAuth()
  @ApiOkResponse({
    type: AnalyticsReportResponse,
    description: 'Aggregate metrics for the last N days',
  })
  @ApiErrors(400, 401, 403)
  @Get('report')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  report(@Query() q: AnalyticsReportQuery): Promise<AnalyticsReportResponse> {
    return this.analytics.report(q.days ?? 7);
  }
}
