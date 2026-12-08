import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsISO8601,
  IsInt,
  IsObject,
  IsOptional,
  Max,
  Min,
  IsString,
  Length,
  Matches,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { EVENT_NAMES, EventName, LIMITS, ROUTE_RE } from './events';

/**
 * One event, as the browser collector sends it. The global ValidationPipe runs with
 * `whitelist` and `forbidNonWhitelisted`, so an unknown top-level field is a 400
 * before this reaches the service; `props` is validated separately, against the
 * closed per-event set in events.ts.
 */
export class AnalyticsEventDto {
  @ApiProperty({ enum: EVENT_NAMES })
  @IsIn(EVENT_NAMES as unknown as string[])
  name!: EventName;

  @ApiProperty({ description: 'Client-generated id for this event; the retry key' })
  @Matches(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, {
    message: 'eventId must be a uuid',
  })
  eventId!: string;

  @ApiProperty({ description: 'Client time of the event (ISO 8601)' })
  @IsISO8601()
  occurredAt!: string;

  @ApiProperty({ enum: ['ar', 'en'] })
  @IsIn(['ar', 'en'])
  locale!: 'ar' | 'en';

  @ApiProperty({ description: "Path template such as '/cars/[id]', never a full URL" })
  @IsString()
  @Length(1, LIMITS.maxRouteLength)
  @Matches(ROUTE_RE, { message: 'route must be a path template' })
  route!: string;

  @ApiProperty({ description: 'Random per-tab id; the API stores only a daily-salted hash' })
  @IsString()
  @Length(16, LIMITS.maxSessionIdLength)
  @Matches(/^[A-Za-z0-9_-]+$/, { message: 'sessionId must be opaque' })
  sessionId!: string;

  @ApiPropertyOptional({ type: Object, description: 'Closed set of properties per event' })
  @IsOptional()
  @IsObject()
  props?: Record<string, unknown>;
}

export class AnalyticsBatchDto {
  @ApiProperty({ type: [AnalyticsEventDto], description: `1..${LIMITS.maxBatch} events` })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(LIMITS.maxBatch)
  @ValidateNested({ each: true })
  @Type(() => AnalyticsEventDto)
  events!: AnalyticsEventDto[];
}

export class AnalyticsIngestResponse {
  @ApiProperty({ description: 'Rows written (duplicates are not counted)' }) accepted!: number;
  @ApiProperty({ description: 'Events already stored under the same session and event id' })
  duplicates!: number;
  @ApiProperty({ description: 'False when collection is switched off on this instance' })
  enabled!: boolean;
}

export class AnalyticsReportQuery {
  @ApiPropertyOptional({ minimum: 1, maximum: 365, default: 7 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(365)
  days?: number;
}

/** One reporting day. `sessions` counts distinct daily-salted session hashes, not people. */
export class AnalyticsDailyRow {
  @ApiProperty({ example: '2026-12-08' }) day!: string;
  @ApiProperty({ example: 12 }) sessions!: number;
  @ApiProperty({ example: 34 }) events!: number;
}

export class AnalyticsVehicleCount {
  @ApiProperty({ format: 'uuid' }) vehicle_id!: string;
  @ApiProperty() count!: number;
}

export class AnalyticsFilterCount {
  @ApiProperty() filter!: string;
  @ApiProperty() value!: string;
  @ApiProperty() count!: number;
}

export class AnalyticsReportWindow {
  @ApiProperty() days!: number;
  @ApiProperty({ example: '2026-12-02' }) from!: string;
  @ApiProperty({ example: '2026-12-08' }) to!: string;
  @ApiProperty({ example: 'Africa/Cairo' }) timezone!: string;
}

export class AnalyticsReportTotals {
  @ApiProperty() events!: number;
  @ApiProperty({ type: 'object', additionalProperties: { type: 'number' } })
  events_by_name!: Record<string, number>;
}

export class AnalyticsCatalogueSection {
  @ApiProperty() count!: number;
  @ApiProperty() sessions!: number;
}

export class AnalyticsSearchesSection {
  @ApiProperty() count!: number;
  @ApiProperty() zero_results!: number;
}

export class AnalyticsVehiclesSection {
  @ApiProperty({ type: [AnalyticsVehicleCount] }) viewed!: AnalyticsVehicleCount[];
  @ApiProperty({ type: [AnalyticsVehicleCount] }) compared!: AnalyticsVehicleCount[];
  @ApiProperty({ type: [AnalyticsVehicleCount] }) saved!: AnalyticsVehicleCount[];
}

export class AnalyticsStudioSection {
  @ApiProperty() started!: number;
  @ApiProperty() started_sessions!: number;
  @ApiProperty() designs_created!: number;
  @ApiProperty() design_sessions!: number;
  @ApiProperty({ type: Number, nullable: true, description: 'design sessions / studio sessions' })
  design_rate!: number | null;
}

export class AnalyticsReturningSection {
  @ApiProperty({ enum: [false] }) available!: false;
  @ApiProperty() reason!: string;
}

/** The report body. Aggregates only: no row, no session and no identifier is ever returned. */
export class AnalyticsReportResponse {
  @ApiProperty({ type: AnalyticsReportWindow }) window!: AnalyticsReportWindow;
  @ApiProperty({ type: AnalyticsReportTotals }) totals!: AnalyticsReportTotals;
  @ApiProperty({ type: [AnalyticsDailyRow] }) active_sessions_daily!: AnalyticsDailyRow[];
  @ApiProperty({ type: AnalyticsCatalogueSection }) catalogue!: AnalyticsCatalogueSection;
  @ApiProperty({ type: AnalyticsSearchesSection }) searches!: AnalyticsSearchesSection;
  @ApiProperty({ type: [AnalyticsFilterCount] }) filters!: AnalyticsFilterCount[];
  @ApiProperty({ type: AnalyticsVehiclesSection }) vehicles!: AnalyticsVehiclesSection;
  @ApiProperty({ type: AnalyticsStudioSection }) studio!: AnalyticsStudioSection;
  @ApiProperty({ type: 'object', additionalProperties: { type: 'number' } })
  auth!: Record<string, number>;
  @ApiProperty({ type: AnalyticsReturningSection })
  returning_sessions!: AnalyticsReturningSection;
}
