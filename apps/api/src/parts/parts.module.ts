import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DbModule } from '../db/db.module';
import { MediaModule } from '../media/media.module';
import { ModerationModule } from '../moderation/moderation.module';
import {
  PartDealersController,
  PartOffersAdminController,
  PartOffersController,
} from './parts-marketplace.controller';
import { PartsExpiryScheduler } from './parts-expiry.scheduler';
import { PartsMarketplaceService } from './parts-marketplace.service';
import {
  PartBrandsController,
  PartCategoriesController,
  PartsController,
} from './parts.controller';
import { PartsService } from './parts.service';
import { PartPhotoController } from './part-photo.controller';

/**
 * Two surfaces: the read-only catalogue (PartsService, publication gate in SQL)
 * and the dealer marketplace (PartsMarketplaceService: offers over shared part
 * definitions, review before publishing, 30-day expiry, no in-site payment).
 */
@Module({
  imports: [DbModule, AuthModule, ModerationModule, MediaModule],
  controllers: [
    PartsController,
    PartBrandsController,
    PartCategoriesController,
    PartOffersController,
    PartDealersController,
    PartOffersAdminController,
    PartPhotoController,
  ],
  providers: [PartsService, PartsMarketplaceService, PartsExpiryScheduler],
})
export class PartsModule {}
