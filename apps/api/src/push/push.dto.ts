import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDefined,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';

const trimmed = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** The two keys a browser hands out for one subscription. */
export class PushSubscriptionKeysDto {
  @ApiProperty({
    description:
      'PushSubscription.getKey("p256dh"), base64url. Stored to encrypt the payload; never returned.',
    example:
      'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
  })
  @Transform(trimmed)
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{40,200}$/, { message: 'p256dh must be base64url' })
  p256dh!: string;

  @ApiProperty({
    description:
      'PushSubscription.getKey("auth"), base64url. Stored to encrypt the payload; never returned.',
    example: 'tBHItJI5svbpez7KI4CCXg',
  })
  @Transform(trimmed)
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{10,100}$/, { message: 'auth must be base64url' })
  auth!: string;
}

/**
 * The browser's own PushSubscription, as `toJSON()` gives it.
 *
 * The keys are required: without them the platform can store a row it can never
 * deliver to, which is worse than refusing the registration.
 */
export class RegisterPushSubscriptionDto {
  @ApiProperty({
    description: 'The push service endpoint from PushSubscription.endpoint. https only.',
    maxLength: 2048,
    example: 'https://fcm.googleapis.com/fcm/send/dQw4w9WgXcQ:APA91bH...',
  })
  @Transform(trimmed)
  @IsString()
  @MaxLength(2048)
  @IsUrl({ protocols: ['https'], require_protocol: true, require_tld: false })
  endpoint!: string;

  @ApiProperty({ type: PushSubscriptionKeysDto })
  @IsDefined({ message: 'keys are required: without them a stored row can never be delivered to' })
  @ValidateNested()
  @Type(() => PushSubscriptionKeysDto)
  keys!: PushSubscriptionKeysDto;

  @ApiPropertyOptional({
    description: 'The browser string, shown back to the user so they can recognise the device.',
    maxLength: 300,
    example: 'Mozilla/5.0 (Linux; Android 14) Chrome/121',
  })
  @Transform(trimmed)
  @IsOptional()
  @IsString()
  @MaxLength(300)
  userAgent?: string;
}

/** One stored subscription, as the account screen sees it. No key material. */
export class PushSubscriptionRecord {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({
    description: 'The push service endpoint. Not a secret: it is this browser’s own.',
  })
  endpoint!: string;
  @ApiProperty({ type: String, nullable: true }) userAgent!: string | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  lastSuccessAt!: string | null;
  @ApiProperty({ description: 'Consecutive failed deliveries; reset by a successful one.' })
  failureCount!: number;
}

export class PushSubscriptionList {
  @ApiProperty({ type: [PushSubscriptionRecord] }) items!: PushSubscriptionRecord[];
}

/**
 * Opting out, by the endpoint the browser already holds.
 *
 * A POST rather than a DELETE: the web app calls this API from the browser, and
 * app.setup.ts allows GET, POST and OPTIONS across origins. A DELETE would be
 * refused at the preflight, and widening the CORS method list is a change to the
 * API's whole surface for one route.
 */
export class RevokePushSubscriptionDto {
  @ApiProperty({ maxLength: 2048, description: 'The endpoint to stop sending to.' })
  @Transform(trimmed)
  @IsString()
  @MaxLength(2048)
  endpoint!: string;
}

/** What the browser needs to call pushManager.subscribe(). */
export class VapidPublicKey {
  @ApiProperty({
    description:
      'False when this deployment has no VAPID keys. The client then hides the opt-in instead of subscribing to nothing.',
  })
  enabled!: boolean;

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'The applicationServerKey for pushManager.subscribe(), base64url. Null when disabled.',
  })
  publicKey!: string | null;
}

/** The notification categories a user can turn off. */
export const PREFERENCE_CATEGORIES = [
  'buildUpdates',
  'communityActivity',
  'marketplaceUpdates',
  'productNews',
] as const;

export type PreferenceCategory = (typeof PREFERENCE_CATEGORIES)[number];

export class NotificationPreferences {
  @ApiProperty({ description: 'A saved build finished, failed or was compared.' })
  buildUpdates!: boolean;

  @ApiProperty({ description: 'A comment, reply, like or follow on the user’s own content.' })
  communityActivity!: boolean;

  @ApiProperty({ description: 'A parts listing the user follows changed.' })
  marketplaceUpdates!: boolean;

  @ApiProperty({ description: 'Platform news. Off unless the user turns it on.' })
  productNews!: boolean;

  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
}

/**
 * A partial update: a field the request omits keeps its stored value, so a client
 * that shows one switch does not have to resend the other three.
 */
export class UpdateNotificationPreferencesDto {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() buildUpdates?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() communityActivity?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() marketplaceUpdates?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() productNews?: boolean;
}
