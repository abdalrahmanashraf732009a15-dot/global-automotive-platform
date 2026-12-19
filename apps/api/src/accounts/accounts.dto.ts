import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsOptional, Matches, MaxLength } from 'class-validator';

/** E.164 as the table defines it: a plus, a non-zero country code, 8 to 15 digits. */
export const PHONE_E164 = /^\+[1-9][0-9]{7,14}$/;

const trimmed = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** At least one of the two identifiers is required; the service refuses a body with
 *  neither, and the table's own check refuses it again at the last line of defence. */
export class CreateAccountDto {
  @ApiPropertyOptional({ maxLength: 320, example: 'owner@example.com' })
  @Transform(trimmed)
  @IsOptional()
  @IsEmail()
  @MaxLength(320)
  email?: string;

  @ApiPropertyOptional({ example: '+201117968765', description: 'E.164, with the leading plus' })
  @Transform(trimmed)
  @IsOptional()
  @Matches(PHONE_E164, { message: 'phone must be E.164, e.g. +201117968765' })
  phone?: string;
}

export class AccountRecord {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ type: String, nullable: true }) email!: string | null;
  @ApiProperty({ type: String, nullable: true, example: '+201117968765' })
  phone!: string | null;
  @ApiProperty({ example: 'pending' }) status!: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}
