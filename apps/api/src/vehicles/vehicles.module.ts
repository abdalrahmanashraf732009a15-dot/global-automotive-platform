import { Module } from '@nestjs/common';
import { MediaModule } from '../media/media.module';
import { VehicleImagesService } from './vehicle-images.service';
import { VehiclesController } from './vehicles.controller';
import { VehiclesService } from './vehicles.service';

@Module({
  imports: [MediaModule],
  controllers: [VehiclesController],
  providers: [VehiclesService, VehicleImagesService],
})
export class VehiclesModule {}
