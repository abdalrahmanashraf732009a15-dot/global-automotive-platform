import { Body, Controller, HttpCode, Inject, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ApiErrors } from '../common/error-response';
import type { CookieOptions, Request, Response } from 'express';
import { API_PREFIX } from '../config/api-version';
import { APP_CONFIG, AppConfig } from '../config/env';
import { AccessTokenResponse, LoginDto, RegisterDto } from './auth.dto';
import { AuthService } from './auth.service';

export const REFRESH_COOKIE = 'gap_rt';
/**
 * The cookie is only sent to /auth/*, so ordinary API calls never carry the refresh token.
 * WP63: the path is the versioned one, or the cookie would never reach the routes that
 * rotate it once the surface moved under /api/v1.
 */
export const REFRESH_COOKIE_PATH = `/${API_PREFIX}/auth`;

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

  /**
   * Login is counted by ClientThrottlerGuard, on two counters - the address it came from and
   * a fingerprint of the account it named - so @Throttle here would be a third count on the
   * same attempt, at a different limit, over a store the other two do not use. The guard
   * refuses with the same 429 shape and the same headers.
   */
  @Post('login')
  @HttpCode(200)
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

  /**
   * Public sign-up (separate page from sign-in in the approved design).
   * Refused with 403 REGISTRATION_CLOSED unless the deployment set
   * PUBLIC_REGISTRATION=open. Throttled like the other public write forms:
   * creating accounts is a write a stranger can repeat.
   */
  @Post('register')
  @HttpCode(201)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiErrors(400, 403, 409, 429)
  @ApiCreatedResponse({
    type: AccessTokenResponse,
    description: 'Account created and signed in; sets the HttpOnly refresh cookie gap_rt',
  })
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AccessTokenResponse> {
    const t = await this.auth.register(
      dto.email,
      dto.password,
      dto.displayName,
      dto.locale,
      req.headers['user-agent'],
    );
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
}
