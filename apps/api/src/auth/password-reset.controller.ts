import { Body, Controller, HttpCode, Post, Req } from '@nestjs/common';
import { ApiAcceptedResponse, ApiNoContentResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { ApiErrors } from '../common/error-response';
import { AUTH_THROTTLE } from '../config/auth-throttle';
import {
  PasswordResetAccepted,
  PasswordResetConfirmDto,
  PasswordResetRequestDto,
} from './auth.dto';
import { PasswordResetService } from './password-reset.service';

@ApiTags('auth')
@Controller('auth/password-reset')
export class PasswordResetController {
  constructor(private readonly resets: PasswordResetService) {}

  /**
   * Ask for a reset link. The answer is the same for an address with an account and one
   * without, so this route cannot be used to find out who has an account.
   */
  @Post('request')
  @HttpCode(202)
  @Throttle({ default: AUTH_THROTTLE })
  @ApiErrors(400)
  @ApiAcceptedResponse({
    type: PasswordResetAccepted,
    description:
      'The same answer whether or not the address has an account. If it does, a link is on its way.',
  })
  async request(
    @Body() dto: PasswordResetRequestDto,
    @Req() req: Request,
  ): Promise<PasswordResetAccepted> {
    await this.resets.request(dto.email, req.ip);
    return { status: 'accepted' };
  }

  /** Spend the link: set the new password and sign the account out everywhere. */
  @Post('confirm')
  @HttpCode(204)
  @Throttle({ default: AUTH_THROTTLE })
  @ApiErrors(400)
  @ApiNoContentResponse({
    description: 'Password changed, the link is spent, every session of the account is revoked.',
  })
  async confirm(@Body() dto: PasswordResetConfirmDto, @Req() req: Request): Promise<void> {
    await this.resets.confirm(dto.token, dto.password, req.ip);
  }
}
