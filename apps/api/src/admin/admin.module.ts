import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AdminModerationController } from './admin-moderation.controller';
import { AdminModerationService } from './admin-moderation.service';
import { AdminUsersController } from './admin-users.controller';
import { AdminUsersService } from './admin-users.service';
import { CompaniesController } from './companies.controller';
import { CompaniesService } from './companies.service';

@Module({
  imports: [AuthModule],
  controllers: [AdminUsersController, AdminModerationController, CompaniesController],
  providers: [AdminUsersService, AdminModerationService, CompaniesService],
})
export class AdminModule {}
