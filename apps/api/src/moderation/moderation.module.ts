import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ModerationController, OfferReportController } from './moderation.controller';
import { ModerationService } from './moderation.service';

/**
 * Pre-moderation/spam holds, penalties and part-offer reports. Community and
 * parts creation call ModerationService.gate/assess*; admin endpoints for
 * penalties and the offer-report queue live on AdminModerationController.
 */
@Module({
  imports: [AuthModule],
  controllers: [ModerationController, OfferReportController],
  providers: [ModerationService],
  exports: [ModerationService],
})
export class ModerationModule {}
