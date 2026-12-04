import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AdminModerationController } from './admin-moderation.controller';
import { AdminModerationService } from './admin-moderation.service';
import { AdminUsersController } from './admin-users.controller';
import { AdminUsersService } from './admin-users.service';

@Module({
  imports: [AuthModule],
  controllers: [AdminUsersController, AdminModerationController],
  providers: [AdminUsersService, AdminModerationService],
})
export class AdminModule {}
