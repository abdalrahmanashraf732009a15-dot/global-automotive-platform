import { Module } from '@nestjs/common';
import { LicensesModule } from '../licenses/licenses.module';
import { MediaService } from './media.service';

@Module({ imports: [LicensesModule], providers: [MediaService], exports: [MediaService] })
export class MediaModule {}
