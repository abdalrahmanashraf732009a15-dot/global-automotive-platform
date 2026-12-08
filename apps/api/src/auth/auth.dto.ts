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

export class AccessTokenResponse {
  @ApiProperty({ description: 'Short-lived JWT (15 minutes). Send as Authorization: Bearer.' })
  access!: string;
  @ApiProperty({ example: 900 }) expiresIn!: number;
}

export class ChangePasswordDto {
  @ApiProperty({ minLength: 8, maxLength: 128 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  currentPassword!: string;

  @ApiProperty({
    minLength: 12,
    maxLength: 128,
    description: 'Same 12-character floor as create-user',
  })
  @IsString()
  @MinLength(12)
  @MaxLength(128)
  newPassword!: string;
}
