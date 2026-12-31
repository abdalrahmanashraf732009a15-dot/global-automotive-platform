import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ModerationModule } from '../moderation/moderation.module';
import { AdminController } from './admin.controller';
import { AdminModerationController } from './admin-moderation.controller';
import { AdminModerationService } from './admin-moderation.service';
import { AdminService } from './admin.service';
import { AdminUsersController } from './admin-users.controller';
import { AdminUsersService } from './admin-users.service';
import { BulkService } from './bulk.service';
import { CompaniesController } from './companies.controller';
import { CompaniesService } from './companies.service';
import { ImagesService } from './images.service';
import { ManufacturersService } from './manufacturers.service';
import { Models3dService } from './3d.service';

@Module({
  imports: [AuthModule, ModerationModule],
  controllers: [
    AdminUsersController,
    AdminModerationController,
    // WP17's outreach CRM owns /admin/companies; WP12's catalogue companies are
    // manufacturers, which is what the review console's companies tab lists.
    CompaniesController,
    AdminController,
  ],
  providers: [
    AdminUsersService,
    AdminModerationService,
    CompaniesService,
    AdminService,
    BulkService,
    ManufacturersService,
    ImagesService,
    Models3dService,
  ],
})
export class AdminModule {}
