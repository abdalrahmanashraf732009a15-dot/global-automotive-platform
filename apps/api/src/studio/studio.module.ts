import { Module } from '@nestjs/common';
import { CameraPresetsController } from './camera-presets.controller';
import { CameraPresetsService } from './camera-presets.service';

/** Stage 04 criterion 3: the studio's named camera views, interior included. */
@Module({ controllers: [CameraPresetsController], providers: [CameraPresetsService] })
export class StudioModule {}
