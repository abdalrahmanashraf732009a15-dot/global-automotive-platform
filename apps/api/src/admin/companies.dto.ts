import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const trimmed = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** The five values a right can hold, in the order the report's matrix prints them. */
export const RIGHTS_STATES = ['pending', 'allowed', 'approved', 'rejected', 'removed'] as const;

/** Where the conversation stands. Not the same question as what each right is. */
export const OUTREACH_STATES = ['pending', 'contacted', 'rejected', 'approved', 'removed'] as const;

/** The four states the tracker computes, and the filter values this API accepts. */
export const OUTREACH_VIEWS = [
  'not_contacted',
  'contacted',
  'follow_up_due',
  'follow_up_overdue',
] as const;

/** How a touch travelled. A reply is a touch too. */
export const TOUCH_DIRECTIONS = ['outbound', 'inbound'] as const;

/** The channels scripts/company/outreach-tracker.ts and 0015 both allow. */
export const TOUCH_CHANNELS = ['email', 'phone', 'contact-form', 'in-person', 'postal'] as const;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
/** A catalogue slug: lower-case, digits and single hyphens (companies_id_slug). */
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export class ListCompaniesQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100_000) page?: number = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number = 25;
  @IsOptional() @IsString() @MaxLength(120) search?: string;
  /** One of the four computed states: not_contacted, contacted, follow_up_due, follow_up_overdue. */
  @IsOptional() @IsIn(OUTREACH_VIEWS as unknown as string[]) view?: string;
  /** The day the states are computed against. Defaults to today in Africa/Cairo. */
  @IsOptional()
  @Matches(ISO_DATE, { message: 'on must be a calendar day, YYYY-MM-DD' })
  on?: string;
}

export class OutreachQueueQuery {
  @IsOptional()
  @Matches(ISO_DATE, { message: 'on must be a calendar day, YYYY-MM-DD' })
  on?: string;
}

export class RecordTouchDto {
  @ApiProperty({ enum: TOUCH_DIRECTIONS, example: 'outbound' })
  @IsIn(TOUCH_DIRECTIONS as unknown as string[])
  direction!: string;

  @ApiProperty({ enum: TOUCH_CHANNELS, example: 'email' })
  @IsIn(TOUCH_CHANNELS as unknown as string[])
  channel!: string;

  @ApiProperty({
    example: '2026-12-08',
    description: 'The day it happened. A day after today is refused: a plan is not a message.',
  })
  @Transform(trimmed)
  @Matches(ISO_DATE, { message: 'occurredOn must be a calendar day, YYYY-MM-DD' })
  occurredOn!: string;

  @ApiProperty({ maxLength: 320, example: '3d-administration@bmw.de' })
  @Transform(trimmed)
  @IsString()
  @MinLength(1)
  @MaxLength(320)
  contact!: string;

  @ApiPropertyOptional({ maxLength: 200 })
  @Transform(trimmed)
  @IsOptional()
  @IsString()
  @MaxLength(200)
  subject?: string;

  @ApiPropertyOptional({ maxLength: 4000 })
  @Transform(trimmed)
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  notes?: string;
}

export class ScheduleFollowUpDto {
  @ApiProperty({
    example: '2026-12-22',
    description: 'The day the next word is due. A day before today is refused.',
  })
  @Transform(trimmed)
  @Matches(ISO_DATE, { message: 'dueOn must be a calendar day, YYYY-MM-DD' })
  dueOn!: string;

  @ApiProperty({ maxLength: 2000, example: 'No reply to the request of 2026-12-08.' })
  @Transform(trimmed)
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  reason!: string;
}

/** One row of the list: the company, its three rights and where the conversation stands. */
export class CompanySummary {
  @ApiProperty() id!: string;
  @ApiProperty() nameEn!: string;
  @ApiProperty() nameAr!: string;
  @ApiProperty() country!: string;
  @ApiProperty() website!: string;
  @ApiProperty({ enum: RIGHTS_STATES }) dataRights!: string;
  @ApiProperty({ enum: RIGHTS_STATES }) imageRights!: string;
  @ApiProperty({ enum: RIGHTS_STATES }) model3dRights!: string;
  @ApiProperty({ enum: OUTREACH_STATES }) outreachStatus!: string;
  @ApiProperty({
    enum: OUTREACH_VIEWS,
    description:
      'Computed from the outreach rows and the day asked about: not_contacted has no touch, followed by a follow-up date, due on that day, or overdue after it.',
  })
  state!: string;
  @ApiProperty() touchCount!: number;
  @ApiProperty({ type: String, nullable: true, example: '2026-12-08' })
  lastTouchOn!: string | null;
  @ApiProperty({ type: String, nullable: true, example: '2026-12-22' })
  nextFollowUpOn!: string | null;
}

export class CompanyList {
  @ApiProperty() total!: number;
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
  @ApiProperty({ example: '2026-12-15', description: 'The day the states were computed against.' })
  on!: string;
  @ApiProperty({ type: [CompanySummary] }) items!: CompanySummary[];
}

export class OutreachTouch {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: TOUCH_DIRECTIONS }) direction!: string;
  @ApiProperty({ enum: TOUCH_CHANNELS }) channel!: string;
  @ApiProperty({ example: '2026-12-08' }) occurredOn!: string;
  @ApiProperty() contact!: string;
  @ApiProperty({ type: String, nullable: true }) subject!: string | null;
  @ApiProperty({ type: String, nullable: true }) notes!: string | null;
  @ApiProperty({ type: String, nullable: true, format: 'uuid' }) recordedBy!: string | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}

export class OutreachFollowUp {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: '2026-12-22' }) dueOn!: string;
  @ApiProperty() reason!: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}

export class CompanyDetail extends CompanySummary {
  @ApiProperty() notes!: string;
  @ApiProperty({ type: [OutreachTouch] }) touches!: OutreachTouch[];
  /** The one date the next word is due, or null when none is set. The same shape
   *  vdv.dto.ts uses for a nullable object: `oneOf` with an explicit null branch, because
   *  `nullable` on an `allOf` reference does not let a null through the contract test. */
  @ApiProperty({
    oneOf: [
      { $ref: '#/components/schemas/OutreachFollowUp' },
      { type: 'object', nullable: true, enum: [null] },
    ],
  })
  followUp!: OutreachFollowUp | null;
}

export class OutreachQueueItem {
  @ApiProperty() companyId!: string;
  @ApiProperty() nameEn!: string;
  @ApiProperty({ example: '2026-12-22' }) dueOn!: string;
  @ApiProperty() reason!: string;
  @ApiProperty({
    enum: ['follow_up_due', 'follow_up_overdue'],
    description: 'due today, or already past the day it was set for.',
  })
  state!: string;
}

export class OutreachQueue {
  @ApiProperty({ example: '2026-12-22' }) on!: string;
  @ApiProperty({ type: [OutreachQueueItem] }) items!: OutreachQueueItem[];
}

/** One company id, as the path carries it. Refused before it reaches a query. */
export function assertCompanyId(id: string): string {
  if (!SLUG.test(id)) throw new Error(`not a company id: ${id}`);
  return id;
}
