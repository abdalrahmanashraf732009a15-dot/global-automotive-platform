import { Module } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../config/env';
import { AuthModule } from '../auth/auth.module';
import { LicensesModule } from '../licenses/licenses.module';
import { MediaController } from './media.controller';
import { MediaService } from './media.service';
import { MediaUploadService, STORAGE_DRIVER } from './media-upload.service';
import { LocalDiskDriver } from './storage';

@Module({
  imports: [AuthModule, LicensesModule],
  controllers: [MediaController],
  providers: [
    MediaService,
    MediaUploadService,
    {
      provide: STORAGE_DRIVER,
      inject: [APP_CONFIG],
      useFactory: (cfg: AppConfig) => new LocalDiskDriver(cfg.mediaDir),
    },
  ],
  exports: [MediaService, MediaUploadService, STORAGE_DRIVER],
})
export class MediaModule {}
