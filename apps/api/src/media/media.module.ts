import { Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { APP_CONFIG, AppConfig } from '../config/env';
import { AuthModule } from '../auth/auth.module';
import { LicensesModule } from '../licenses/licenses.module';
import { MediaController } from './media.controller';
import { MediaService } from './media.service';
import { MediaUploadService, STORAGE_DRIVER } from './media-upload.service';
import { LocalDiskDriver } from './storage';

@Module({
  imports: [
    AuthModule,
    LicensesModule,
    // The upload size limit comes from configuration (MEDIA_MAX_BYTES, default 10 MiB) and is
    // enforced by the multipart parser on the server, not by anything the web page does.
    MulterModule.registerAsync({
      inject: [APP_CONFIG],
      useFactory: (cfg: AppConfig) => ({ limits: { fileSize: cfg.mediaMaxBytes } }),
    }),
  ],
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
  exports: [MediaService, MediaUploadService],
})
export class MediaModule {}
