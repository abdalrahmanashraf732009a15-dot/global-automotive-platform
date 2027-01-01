import {
  Body,
  Controller,
  Get,
  Patch,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { ApiErrors } from '../common/error-response';
import { requireSurfaceOpen } from '../config/surface-flags';
import { JwtAuthGuard, AuthedRequest } from '../auth/jwt-auth.guard';
import { ProfileRecord, UsersService } from './users.service';

class MeResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ type: [String] }) roles!: string[];
  @ApiProperty({ type: String, nullable: true }) localeCode!: string | null;
}

class ProfileResponse {
  @ApiProperty({ format: 'uuid' }) userId!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ type: [String] }) roles!: string[];
  @ApiProperty({ type: String, nullable: true }) localeCode!: string | null;
  @ApiProperty({ type: String, nullable: true }) displayName!: string | null;
  @ApiProperty({ type: String, nullable: true }) handle!: string | null;
  @ApiProperty({ type: String, nullable: true }) bio!: string | null;
  @ApiProperty({ type: String, nullable: true }) countryCode!: string | null;
  @ApiProperty() units!: string;
  @ApiProperty() isPublic!: boolean;
}

/** A profile edit. Every field is optional and stored; email and roles are
 *  deliberately absent — they are not the user's to change here. */
class UpdateProfileDto {
  @ApiPropertyOptional({ maxLength: 80 })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  displayName?: string;

  @ApiPropertyOptional({ maxLength: 40, description: 'Lowercase letters, digits and hyphens' })
  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9][a-z0-9-]{1,39}$/, {
    message: 'handle must be lowercase letters, digits and hyphens',
  })
  handle?: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 500 })
  @IsOptional()
  @ValidateIf((o: UpdateProfileDto) => o.bio !== null)
  @IsString()
  @MaxLength(500)
  bio?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, description: 'ISO country code' })
  @IsOptional()
  @ValidateIf((o: UpdateProfileDto) => o.countryCode !== null)
  @IsString()
  @Matches(/^[A-Za-z]{2}$/)
  countryCode?: string | null;

  @ApiPropertyOptional({ enum: ['metric', 'imperial'] })
  @IsOptional()
  @IsIn(['metric', 'imperial'])
  units?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @ApiPropertyOptional({ type: String, nullable: true, enum: ['ar', 'en'] })
  @IsOptional()
  @ValidateIf((o: UpdateProfileDto) => o.localeCode !== null)
  @IsIn(['ar', 'en'])
  localeCode?: string | null;
}

@ApiTags('users')
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOkResponse({ type: MeResponse })
  @ApiErrors(401)
  async me(@Req() req: AuthedRequest): Promise<MeResponse> {
    const user = await this.users.findById(req.user.sub);
    /* A suspended or deleted account behind a still-valid token is an
       authentication failure (401), not a missing resource: the documented
       contract carries no 404 for /users/me. */
    if (!user || user.status !== 'active')
      throw new UnauthorizedException({ code: 'USER_NOT_ACTIVE', message: 'User is not active' });
    return {
      id: user.id,
      email: user.email,
      roles: await this.users.rolesOf(user.id),
      localeCode: user.localeCode,
    };
  }

  /**
   * The account page's profile. Behind the account surface flag: an
   * expanded-launch surface, closed by default and opened only explicitly
   * (see config/surface-flags.ts).
   */
  @Get('me/profile')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOkResponse({ type: ProfileResponse })
  /* No documented 404: the guard answers a suspended or deleted account
     401 before this handler runs, as on GET /users/me. */
  @ApiErrors(401, 403)
  profile(@Req() req: AuthedRequest): Promise<ProfileRecord> {
    requireSurfaceOpen('account');
    return this.users.profileOf(req.user.sub);
  }

  @Patch('me/profile')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOkResponse({ type: ProfileResponse })
  @ApiErrors(400, 401, 403, 409)
  updateProfile(@Req() req: AuthedRequest, @Body() dto: UpdateProfileDto): Promise<ProfileRecord> {
    requireSurfaceOpen('account');
    return this.users.updateProfile(req.user.sub, dto);
  }
}
