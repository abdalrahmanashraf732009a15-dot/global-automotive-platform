import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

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

/**
 * A visitor's own sign-up (META-016 section 5, template 19).
 *
 * The password floor is 12 here, above the 8 the login form accepts: login must not
 * reveal the policy, so it validates only what it can check without telling an
 * attacker the rule. This is the one place the rule is stated.
 */
export class RegisterDto {
  @ApiProperty({ example: 'driver@example.com' })
  @IsEmail()
  @MaxLength(320)
  email!: string;

  @ApiProperty({ minLength: 12, maxLength: 128 })
  @IsString()
  @MinLength(12)
  @MaxLength(128)
  password!: string;
}

export class RegisterResponse {
  @ApiProperty() id!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ example: 'active' }) status!: string;
}

export class AccessTokenResponse {
  @ApiProperty({ description: 'Short-lived JWT (15 minutes). Send as Authorization: Bearer.' })
  access!: string;
  @ApiProperty({ example: 900 }) expiresIn!: number;
}
