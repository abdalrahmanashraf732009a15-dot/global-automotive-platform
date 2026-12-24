import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { VdvController } from './vdv.controller';
import { VdvService } from './vdv.service';

@Module({
  imports: [AuthModule],
  controllers: [VdvController],
  providers: [VdvService],
  exports: [VdvService],
})
export class VdvModule {}
