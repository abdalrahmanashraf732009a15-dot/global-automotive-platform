import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Db } from '../db/db.module';
import {
  CompanyDetail,
  CompanyList,
  CompanySummary,
  ListCompaniesQuery,
  OutreachFollowUp,
  OutreachQueue,
  OutreachTouch,
  RecordTouchDto,
  ScheduleFollowUpDto,
} from './companies.dto';

/**
 * The company CRM: the ten companies, their three rights, and every touch with them.
 *
 * The state a company is in is computed, not stored: `not_contacted` when no touch
 * exists, then `follow_up_due` on the day the follow-up is set for and
 * `follow_up_overdue` after it. It is the same rule
 * `scripts/company/outreach-tracker.ts` applies to the same rows, and it is computed
 * against a day the caller names - the API does not read a clock it cannot show,
 * and a test can stand on any date.
 *
 * Nothing here sends anything. A touch is a record of a message that already went;
 * the follow-up is a date and a reason. `0015` refuses the shapes that would blur
 * the two, and this service refuses a date in the future before the database has to.
 */

const CAIRO = 'Africa/Cairo';

/** Today in the project's calendar, as `YYYY-MM-DD`. No DST arithmetic: Intl has it. */
export function todayInCairo(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: CAIRO,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

interface CompanyRow {
  id: string;
  name_en: string;
  name_ar: string;
  country: string;
  website: string;
  data_rights: string;
  image_rights: string;
  model_3d_rights: string;
  outreach_status: string;
  notes: string;
  state: string;
  touch_count: number;
  last_touch_on: string | null;
  next_follow_up_on: string | null;
}

interface TouchRow {
  id: string;
  kind: string;
  direction: string | null;
  channel: string | null;
  occurred_on: string | null;
  due_on: string | null;
  contact: string | null;
  subject: string | null;
  notes: string | null;
  reason: string | null;
  recorded_by: string | null;
  created_at: Date;
}

/** The one place the state rule is written, so the list, the filter and the queue agree. */
const STATE_SQL = `
  CASE
    WHEN NOT EXISTS (SELECT 1 FROM company_outreach t WHERE t.company_id = c.id AND t.kind = 'touch')
      THEN 'not_contacted'
    WHEN (SELECT f.due_on FROM company_outreach f WHERE f.company_id = c.id AND f.kind = 'follow_up') IS NULL
      THEN 'contacted'
    WHEN (SELECT f.due_on FROM company_outreach f WHERE f.company_id = c.id AND f.kind = 'follow_up') < $1::date
      THEN 'follow_up_overdue'
    WHEN (SELECT f.due_on FROM company_outreach f WHERE f.company_id = c.id AND f.kind = 'follow_up') = $1::date
      THEN 'follow_up_due'
    ELSE 'contacted'
  END`;

const SELECT_SQL = `
  SELECT c.id, c.name_en, c.name_ar, c.country, c.website,
         c.data_rights, c.image_rights, c.model_3d_rights, c.outreach_status, c.notes,
         ${STATE_SQL} AS state,
         (SELECT count(*) FROM company_outreach t
           WHERE t.company_id = c.id AND t.kind = 'touch')::int AS touch_count,
         (SELECT max(t.occurred_on)::text FROM company_outreach t
           WHERE t.company_id = c.id AND t.kind = 'touch') AS last_touch_on,
         (SELECT f.due_on::text FROM company_outreach f
           WHERE f.company_id = c.id AND f.kind = 'follow_up') AS next_follow_up_on
    FROM companies c`;

function toSummary(row: CompanyRow): CompanySummary {
  return {
    id: row.id,
    nameEn: row.name_en,
    nameAr: row.name_ar,
    country: row.country,
    website: row.website,
    dataRights: row.data_rights,
    imageRights: row.image_rights,
    model3dRights: row.model_3d_rights,
    outreachStatus: row.outreach_status,
    state: row.state,
    touchCount: row.touch_count,
    lastTouchOn: row.last_touch_on,
    nextFollowUpOn: row.next_follow_up_on,
  };
}

function toTouch(row: TouchRow): OutreachTouch {
  return {
    id: row.id,
    direction: row.direction ?? 'outbound',
    channel: row.channel ?? 'email',
    occurredOn: row.occurred_on ?? '',
    contact: row.contact ?? '',
    subject: row.subject,
    notes: row.notes,
    recordedBy: row.recorded_by,
    createdAt: row.created_at.toISOString(),
  };
}

function toFollowUp(row: TouchRow): OutreachFollowUp {
  return {
    id: row.id,
    dueOn: row.due_on ?? '',
    reason: row.reason ?? '',
    createdAt: row.created_at.toISOString(),
  };
}

@Injectable()
export class CompaniesService {
  constructor(private readonly db: Db) {}

  async list(q: ListCompaniesQuery): Promise<CompanyList> {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 25;
    const on = q.on ?? todayInCairo();
    if (!isIsoDate(on))
      throw new BadRequestException({ code: 'BAD_DATE', message: 'on must be a calendar day' });
    const search = q.search?.trim();
    const params: unknown[] = [on];
    const where: string[] = [];
    if (search) {
      params.push(`%${search}%`);
      where.push(`(c.name_en ILIKE $${params.length} OR c.name_ar ILIKE $${params.length})`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const rows = await this.db.query<CompanyRow>(
      `${SELECT_SQL} ${whereSql} ORDER BY c.name_en`,
      params,
    );
    // The state filter runs on the computed column, so it cannot disagree with what
    // the response shows. Ten companies today; a page is cut here, not in SQL, so
    // the filter and the count are the same set.
    const filtered = q.view ? rows.filter((row) => row.state === q.view) : rows;
    const start = (page - 1) * pageSize;
    return {
      total: filtered.length,
      page,
      pageSize,
      on,
      items: filtered.slice(start, start + pageSize).map(toSummary),
    };
  }

  async findById(id: string): Promise<CompanyDetail | null> {
    const rows = await this.db.query<CompanyRow>(`${SELECT_SQL} WHERE c.id = $2`, [
      todayInCairo(),
      id,
    ]);
    const row = rows[0];
    if (!row) return null;
    const outreach = await this.db.query<TouchRow>(
      `SELECT id, kind, direction, channel, occurred_on::text, due_on::text, contact, subject,
              notes, reason, recorded_by, created_at
         FROM company_outreach
        WHERE company_id = $1
        ORDER BY kind, occurred_on DESC NULLS LAST, created_at DESC`,
      [id],
    );
    const followUp = outreach.find((r) => r.kind === 'follow_up');
    return {
      ...toSummary(row),
      notes: row.notes,
      touches: outreach.filter((r) => r.kind === 'touch').map(toTouch),
      followUp: followUp ? toFollowUp(followUp) : null,
    };
  }

  /** A message that already went, or one that came back. Refused if it is dated ahead. */
  async recordTouch(id: string, dto: RecordTouchDto, userId: string): Promise<OutreachTouch> {
    const today = todayInCairo();
    if (!isIsoDate(dto.occurredOn)) {
      throw new BadRequestException({
        code: 'BAD_DATE',
        message: 'occurredOn must be a calendar day',
      });
    }
    if (dto.occurredOn > today) {
      throw new BadRequestException({
        code: 'TOUCH_IN_FUTURE',
        message: `occurredOn ${dto.occurredOn} is after today ${today}: a planned touch is not a touch`,
      });
    }
    await this.assertCompany(id);
    try {
      const rows = await this.db.query<TouchRow>(
        `INSERT INTO company_outreach
           (company_id, kind, direction, channel, occurred_on, contact, subject, notes, recorded_by)
         VALUES ($1, 'touch', $2, $3, $4, $5, $6, $7, $8)
         RETURNING id, kind, direction, channel, occurred_on::text, due_on::text, contact, subject,
                   notes, reason, recorded_by, created_at`,
        [
          id,
          dto.direction,
          dto.channel,
          dto.occurredOn,
          dto.contact,
          dto.subject ?? null,
          dto.notes ?? null,
          userId,
        ],
      );
      return toTouch(rows[0]);
    } catch (error) {
      // 23505 on ux_company_outreach_touch: the same message to the same address on the
      // same day, the same way. A second row would double a conversation.
      if ((error as { code?: string }).code === '23505') {
        throw new BadRequestException({
          code: 'DUPLICATE_TOUCH',
          message: `the same ${dto.channel} ${dto.direction} to ${dto.contact} on ${dto.occurredOn} is already recorded`,
        });
      }
      throw error;
    }
  }

  /** The day the next word is due, replacing the one already set: one company, one date. */
  async scheduleFollowUp(id: string, dto: ScheduleFollowUpDto): Promise<OutreachFollowUp> {
    const today = todayInCairo();
    if (!isIsoDate(dto.dueOn)) {
      throw new BadRequestException({ code: 'BAD_DATE', message: 'dueOn must be a calendar day' });
    }
    if (dto.dueOn < today) {
      throw new BadRequestException({
        code: 'FOLLOW_UP_IN_PAST',
        message: `dueOn ${dto.dueOn} is before today ${today}: a follow-up is set for a day still to come`,
      });
    }
    await this.assertCompany(id);
    const rows = await this.db.query<TouchRow>(
      `INSERT INTO company_outreach (company_id, kind, due_on, reason)
       VALUES ($1, 'follow_up', $2, $3)
       ON CONFLICT (company_id) WHERE kind = 'follow_up'
       DO UPDATE SET due_on = EXCLUDED.due_on, reason = EXCLUDED.reason, created_at = now()
       RETURNING id, kind, direction, channel, occurred_on::text, due_on::text, contact, subject,
                 notes, reason, recorded_by, created_at`,
      [id, dto.dueOn, dto.reason],
    );
    return toFollowUp(rows[0]);
  }

  /** Every follow-up due on or before a day, soonest first: the list to work through. */
  async queue(on?: string): Promise<OutreachQueue> {
    const day = on ?? todayInCairo();
    if (!isIsoDate(day))
      throw new BadRequestException({ code: 'BAD_DATE', message: 'on must be a calendar day' });
    const rows = await this.db.query<{
      company_id: string;
      name_en: string;
      due_on: string;
      reason: string;
    }>(
      `SELECT f.company_id, c.name_en, f.due_on::text AS due_on, f.reason
         FROM company_outreach f
         JOIN companies c ON c.id = f.company_id
        WHERE f.kind = 'follow_up' AND f.due_on <= $1::date
        ORDER BY f.due_on, c.name_en`,
      [day],
    );
    return {
      on: day,
      items: rows.map((row) => ({
        companyId: row.company_id,
        nameEn: row.name_en,
        dueOn: row.due_on,
        reason: row.reason,
        state: row.due_on === day ? 'follow_up_due' : 'follow_up_overdue',
      })),
    };
  }

  private async assertCompany(id: string): Promise<void> {
    const found = await this.db.query<{ id: string }>('SELECT id FROM companies WHERE id = $1', [
      id,
    ]);
    if (found.length === 0) {
      throw new NotFoundException({ code: 'COMPANY_NOT_FOUND', message: 'Company not found' });
    }
  }
}
