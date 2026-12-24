import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsOptional, IsString, Length, MaxLength } from 'class-validator';

/** Trim before validating, so a name or a message made only of spaces fails here
 *  with a 400 instead of reaching the table's own check and becoming a 500. */
const trimmed = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateContactMessageDto {
  @ApiProperty({ maxLength: 120, example: 'Ahmed Ashraf' })
  @Transform(trimmed)
  @IsString()
  @Length(1, 120)
  name!: string;

  @ApiProperty({ maxLength: 320, example: 'ahmed@example.com' })
  @Transform(trimmed)
  @IsEmail()
  @MaxLength(320)
  email!: string;

  @ApiPropertyOptional({ maxLength: 160, example: 'Price missing on a model page' })
  @Transform(trimmed)
  @IsOptional()
  @IsString()
  @MaxLength(160)
  subject?: string;

  @ApiProperty({
    maxLength: 4000,
    description: 'The message itself. Trimmed; a body of only spaces is refused.',
  })
  @Transform(trimmed)
  @IsString()
  @Length(1, 4000)
  body!: string;
}

export class ContactMessageCreated {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'new', description: 'Always new: the row was just written.' })
  status!: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}

export class ContactMessageDetail {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ type: String, nullable: true }) subject!: string | null;
  @ApiProperty() body!: string;
  @ApiProperty({ example: 'new' }) status!: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  handledAt!: string | null;
  @ApiProperty({ type: String, nullable: true, format: 'uuid' }) handledBy!: string | null;
}

/** The three states a message can be in. The table has the same list in a CHECK, so a
 *  value the API forgets to refuse is still refused at the last line of defence. */
export const CONTACT_STATUSES = ['new', 'in_progress', 'closed'] as const;

export class UpdateContactStatusDto {
  @ApiProperty({ enum: CONTACT_STATUSES, example: 'in_progress' })
  @IsIn(CONTACT_STATUSES)
  status!: (typeof CONTACT_STATUSES)[number];
}
