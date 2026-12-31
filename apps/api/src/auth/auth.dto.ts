import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'user@example.com' })
  @IsEmail()
  @MaxLength(320)
  email!: string;

  @ApiProperty({ minLength: 8, maxLength: 128 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;
}

export class AccessTokenResponse {
  @ApiProperty({ description: 'Short-lived JWT (15 minutes). Send as Authorization: Bearer.' })
  access!: string;
  @ApiProperty({ example: 900 }) expiresIn!: number;
}

/**
 * Public sign-up. Separate from login by design (approved design: sign-in and
 * sign-up are separate pages, never stacked tabs). The name is optional and
 * only ever becomes the profile display name; no role can be asked for here —
 * a registered account always gets the plain `user` role.
 */
export class RegisterDto {
  @ApiProperty({ example: 'user@example.com' })
  @IsEmail()
  @MaxLength(320)
  email!: string;

  @ApiProperty({ minLength: 10, maxLength: 128 })
  @IsString()
  @MinLength(10)
  @MaxLength(128)
  password!: string;

  @ApiProperty({ required: false, maxLength: 80 })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  displayName?: string;

  @ApiProperty({ required: false, example: 'ar', maxLength: 10 })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  locale?: string;
}
