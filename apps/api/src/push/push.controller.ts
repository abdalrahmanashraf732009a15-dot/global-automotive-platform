import {
  Body,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { AuthedRequest, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ApiErrors } from '../common/error-response';
import {
  NotificationPreferences,
  PushSubscriptionList,
  PushSubscriptionRecord,
  RegisterPushSubscriptionDto,
  RevokePushSubscriptionDto,
  UpdateNotificationPreferencesDto,
  VapidPublicKey,
} from './push.dto';
import { PushService } from './push.service';

/**
 * Web Push opt-in (WP28).
 *
 * The order of these routes matters to the browser, not to the router: a client
 * asks for the VAPID key first, and subscribes only when it gets one. Every route
 * that touches a subscription or a preference is the signed-in user's own data,
 * so there is no id in any path that could point at somebody else's row, and no
 * role check: a user is allowed to manage exactly their own devices.
 *
 * Opting out is a POST to /push/subscriptions/revoke rather than a DELETE. The web
 * app calls this API from the browser and app.setup.ts allows GET, POST and
 * OPTIONS across origins; a DELETE would die at the preflight, and widening the
 * CORS method list is a change to every route's surface for one of them.
 */
@ApiTags('push')
@Controller('push')
export class PushController {
  constructor(private readonly push: PushService) {}

  /**
   * The applicationServerKey the browser subscribes with. Public: the key is
   * public by design (it is what a push service checks a signature against), and
   * a signed-out visitor needs it before they can be offered anything.
   *
   * `enabled: false` means this deployment has no VAPID keys. It answers 200 with
   * that fact instead of failing, so a client can hide the opt-in rather than
   * showing a switch that cannot work.
   */
  @Get('vapid-public-key')
  @ApiOkResponse({ type: VapidPublicKey })
  getVapidPublicKey(): VapidPublicKey {
    const publicKey = this.push.vapidPublicKey;
    return { enabled: publicKey !== null, publicKey };
  }

  /** The caller's live subscriptions, so the account screen can list their devices. */
  @Get('subscriptions')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOkResponse({ type: PushSubscriptionList })
  @ApiErrors(401)
  async list(@Req() req: AuthedRequest): Promise<PushSubscriptionList> {
    return { items: await this.push.list(req.user.sub) };
  }

  /**
   * Opting in: the browser's PushSubscription, stored against the caller.
   *
   * Registering the same endpoint twice is the normal case, not a mistake - a
   * browser renews its subscription and comes back with new keys - so this
   * answers 201 with the row either way, and the row keeps its id.
   */
  @Post('subscriptions')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiCreatedResponse({ type: PushSubscriptionRecord })
  @ApiErrors(400, 401)
  register(
    @Body() dto: RegisterPushSubscriptionDto,
    @Req() req: AuthedRequest,
  ): Promise<PushSubscriptionRecord> {
    return this.push.register(req.user.sub, dto);
  }

  /**
   * Opting out, by endpoint. Idempotent: turning off something already off is the
   * outcome the caller asked for. An endpoint that belongs to another account is
   * not found, which is all a caller with no right to it should learn.
   */
  @Post('subscriptions/revoke')
  @HttpCode(204)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiNoContentResponse({ description: 'The subscription is off. No body.' })
  @ApiErrors(400, 401, 404)
  async revoke(@Body() dto: RevokePushSubscriptionDto, @Req() req: AuthedRequest): Promise<void> {
    const revoked = await this.push.revoke(req.user.sub, dto.endpoint);
    if (!revoked)
      throw new NotFoundException({
        code: 'PUSH_SUBSCRIPTION_NOT_FOUND',
        message: 'Push subscription not found',
      });
  }

  @Get('preferences')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOkResponse({ type: NotificationPreferences })
  @ApiErrors(401)
  preferences(@Req() req: AuthedRequest): Promise<NotificationPreferences> {
    return this.push.preferences(req.user.sub);
  }

  /**
   * Changes one or more switches. POST rather than PATCH for the same CORS reason
   * as the revoke route above; the body is partial, so a client showing one switch
   * does not have to resend the others.
   */
  @Post('preferences')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOkResponse({ type: NotificationPreferences })
  @ApiErrors(400, 401)
  updatePreferences(
    @Body() dto: UpdateNotificationPreferencesDto,
    @Req() req: AuthedRequest,
  ): Promise<NotificationPreferences> {
    return this.push.updatePreferences(req.user.sub, dto);
  }
}
