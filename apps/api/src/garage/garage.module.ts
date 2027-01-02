import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { GarageController } from './garage.controller';
import { GarageService } from './garage.service';

/** My Garage (branch-review surface, flag-gated in the controller). */
@Module({ imports: [AuthModule], controllers: [GarageController], providers: [GarageService] })
export class GarageModule {}
