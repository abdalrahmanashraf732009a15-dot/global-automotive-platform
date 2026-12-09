import { Body, Controller, HttpCode, Inject, Post, Req, Res, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ApiErrors } from '../common/error-response';
import { Throttle } from '@nestjs/throttler';
import { AUTH_THROTTLE } from '../config/auth-throttle';
import type { CookieOptions, Request, Response } from 'express';
import { APP_CONFIG, AppConfig } from '../config/env';
import { AccessTokenResponse, ChangePasswordDto, LoginDto } from './auth.dto';
import { AuthedRequest, JwtAuthGuard } from './jwt-auth.guard';
import { AuthService } from './auth.service';

export const REFRESH_COOKIE = 'gap_rt';
/** The cookie is only sent to /auth/*, so ordinary API calls never carry the refresh token. */
export const REFRESH_COOKIE_PATH = '/auth';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
  ) {}

  private cookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      secure: this.cfg.cookieSecure,
      sameSite: 'lax',
      path: REFRESH_COOKIE_PATH,
      maxAge: this.cfg.refreshTtlDays * 864e5,
    };
  }

  @Post('login')
  @HttpCode(200)
  @Throttle({ default: AUTH_THROTTLE })
  @ApiErrors(400, 401, 429)
  @ApiOkResponse({
    type: AccessTokenResponse,
    description: 'Sets the HttpOnly refresh cookie gap_rt',
  })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AccessTokenResponse> {
    const t = await this.auth.login(dto.email, dto.password, req.headers['user-agent']);
    res.cookie(REFRESH_COOKIE, t.refresh, this.cookieOptions());
    return { access: t.access, expiresIn: t.expiresIn };
  }

  @Post('refresh')
  @HttpCode(200)
  @ApiCookieAuth('gap_rt')
  @ApiErrors(401)
  @ApiOkResponse({
    type: AccessTokenResponse,
    description: 'Rotates the refresh token and revokes the old one',
  })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AccessTokenResponse> {
    const t = await this.auth.refresh(req.cookies?.[REFRESH_COOKIE], req.headers['user-agent']);
    res.cookie(REFRESH_COOKIE, t.refresh, this.cookieOptions());
    return { access: t.access, expiresIn: t.expiresIn };
  }

  @Post('logout')
  @HttpCode(204)
  @ApiCookieAuth('gap_rt')
  @ApiNoContentResponse({ description: 'Refresh cookie cleared. No body.' })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.auth.logout(req.cookies?.[REFRESH_COOKIE]);
    const { maxAge: _maxAge, ...clear } = this.cookieOptions();
    void _maxAge;
    res.clearCookie(REFRESH_COOKIE, clear);
  }

  @Post('password')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Throttle({ default: AUTH_THROTTLE })
  @ApiErrors(400, 401, 429)
  @ApiOkResponse({
    type: AccessTokenResponse,
    description:
      'Changes the password. Every session of the user, access tokens included, ends at once; this response signs the caller in again with a new session and sets a new gap_rt cookie',
  })
  async changePassword(
    @Body() dto: ChangePasswordDto,
    @Req() req: AuthedRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AccessTokenResponse> {
    const t = await this.auth.changePassword(
      req.user.sub,
      dto.currentPassword,
      dto.newPassword,
      req.headers['user-agent'],
    );
    res.cookie(REFRESH_COOKIE, t.refresh, this.cookieOptions());
    return { access: t.access, expiresIn: t.expiresIn };
  }
}
