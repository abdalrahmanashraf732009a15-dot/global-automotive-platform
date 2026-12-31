import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DbModule } from '../db/db.module';
import {
  PartDealersController,
  PartOffersAdminController,
  PartOffersController,
} from './parts-marketplace.controller';
import { PartsMarketplaceService } from './parts-marketplace.service';
import {
  PartBrandsController,
  PartCategoriesController,
  PartsController,
} from './parts.controller';
import { PartsService } from './parts.service';

/**
 * Two surfaces: the read-only catalogue (PartsService, publication gate in SQL)
 * and the dealer marketplace (PartsMarketplaceService: offers over shared part
 * definitions, review before publishing, 30-day expiry, no in-site payment).
 */
@Module({
  imports: [DbModule, AuthModule],
  controllers: [
    PartsController,
    PartBrandsController,
    PartCategoriesController,
    PartOffersController,
    PartDealersController,
    PartOffersAdminController,
  ],
  providers: [PartsService, PartsMarketplaceService],
})
export class PartsModule {}
