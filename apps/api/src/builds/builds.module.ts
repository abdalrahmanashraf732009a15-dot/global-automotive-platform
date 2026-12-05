import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BuildsController } from './builds.controller';
import { BuildsService } from './builds.service';

/** Stage 04: the A-B comparison surface over the compare_builds SQL function. */
@Module({ imports: [AuthModule], controllers: [BuildsController], providers: [BuildsService] })
export class BuildsModule {}
