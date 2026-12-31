import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DbModule } from '../db/db.module';
import { CommunityController, NewsletterController } from './community.controller';
import { CommunityService } from './community.service';

@Module({
  imports: [DbModule, AuthModule],
  controllers: [CommunityController, NewsletterController],
  providers: [CommunityService],
})
export class CommunityModule {}
