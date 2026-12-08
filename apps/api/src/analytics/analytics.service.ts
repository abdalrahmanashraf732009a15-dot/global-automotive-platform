import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../config/env';
import { Db } from '../db/db.module';
import {
  AnalyticsEventDto,
  AnalyticsIngestResponse,
  AnalyticsReportResponse,
} from './analytics.dto';
import { EventName, validateProps } from './events';
import { dayKey, sessionHash } from './salt';

/** How far a client clock may differ from the server before the event time is clamped. */
const PAST_LIMIT_MS = 24 * 60 * 60 * 1000;
const FUTURE_LIMIT_MS = 5 * 60 * 1000;

type Row = {
  occurredAt: Date;
  occurredDay: string;
  name: EventName;
  locale: 'ar' | 'en';
  route: string;
  sessionHashHex: string;
  eventId: string;
  props: Record<string, string | number | boolean>;
};

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly db: Db,
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
  ) {}

  /**
   * The clock the salt and the clamping read. A method rather than a direct
   * `new Date()` so a test can pin the day and prove the session hash rotates.
   */
  now(): Date {
    return new Date();
  }

  /**
   * Writes one batch. Returns how many rows were new and how many were retries of an
   * event already stored (the unique index on (session_hash, event_id) is the dedupe).
   * A batch with any invalid event is rejected whole: a partially stored batch would
   * make the report silently incomplete.
   */
  async ingest(batch: AnalyticsEventDto[]): Promise<AnalyticsIngestResponse> {
    if (!this.cfg.analyticsEnabled) return { accepted: 0, duplicates: 0, enabled: false };
    const now = this.now();
    const day = dayKey(now, this.cfg.analyticsReportTimezone);
    const rows = batch.map((event) => this.toRow(event, now, day));

    const result = await this.db.query<{ id: string }>(
      `INSERT INTO analytics_events
         (occurred_at, occurred_day, event_name, locale, route, session_hash, event_id, props)
       SELECT u.occurred_at, u.occurred_day::date, u.event_name, u.locale, u.route,
              decode(u.session_hash, 'hex'), u.event_id::uuid, u.props::jsonb
       FROM unnest(
         $1::timestamptz[], $2::text[], $3::text[], $4::text[], $5::text[],
         $6::text[], $7::text[], $8::text[]
       ) AS u(occurred_at, occurred_day, event_name, locale, route, session_hash, event_id, props)
       ON CONFLICT (session_hash, event_id) DO NOTHING
       RETURNING id`,
      [
        rows.map((r) => r.occurredAt.toISOString()),
        rows.map((r) => r.occurredDay),
        rows.map((r) => r.name),
        rows.map((r) => r.locale),
        rows.map((r) => r.route),
        rows.map((r) => r.sessionHashHex),
        rows.map((r) => r.eventId),
        rows.map((r) => JSON.stringify(r.props)),
      ],
    );
    const accepted = result.length;
    return { accepted, duplicates: rows.length - accepted, enabled: true };
  }

  /** The metrics for the last `days` days, from the one SQL function both surfaces read. */
  async report(days: number): Promise<AnalyticsReportResponse> {
    const rows = await this.db.query<{ report: AnalyticsReportResponse }>(
      'SELECT analytics_report($1::int, $2::text) AS report',
      [days, this.cfg.analyticsReportTimezone],
    );
    return rows[0]?.report ?? {};
  }

  private toRow(event: AnalyticsEventDto, now: Date, day: string): Row {
    const checked = validateProps(event.name, event.props ?? {});
    if (!checked.ok) {
      throw new BadRequestException({
        code: 'ANALYTICS_PROP_REJECTED',
        message: `event "${event.name}" carries properties it may not carry`,
        details: checked.problems,
      });
    }
    const parsed = Date.parse(event.occurredAt);
    if (Number.isNaN(parsed)) {
      throw new BadRequestException({
        code: 'ANALYTICS_BAD_TIME',
        message: 'occurredAt is not a valid date',
      });
    }
    const clamped = Math.min(
      Math.max(parsed, now.getTime() - PAST_LIMIT_MS),
      now.getTime() + FUTURE_LIMIT_MS,
    );
    return {
      occurredAt: new Date(clamped),
      occurredDay: dayKey(new Date(clamped), this.cfg.analyticsReportTimezone),
      name: event.name,
      locale: event.locale,
      route: event.route,
      sessionHashHex: sessionHash(this.cfg.analyticsSaltSecret, day, event.sessionId).toString(
        'hex',
      ),
      eventId: event.eventId.toLowerCase(),
      props: checked.props,
    };
  }
}
