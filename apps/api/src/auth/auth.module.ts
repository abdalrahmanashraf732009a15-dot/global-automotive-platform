import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { APP_CONFIG, AppConfig } from '../config/env';
import { ResetThrottle } from '../common/reset-throttle';
import { EmailModule } from '../notifications/email/email.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { PasswordResetController } from './password-reset.controller';
import { PasswordResetService } from './password-reset.service';
import { UsersService } from '../users/users.service';

@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [APP_CONFIG],
      useFactory: (cfg: AppConfig) => ({
        secret: cfg.jwtAccessSecret,
        signOptions: { algorithm: 'HS256' },
      }),
    }),
    EmailModule,
  ],
  controllers: [AuthController, PasswordResetController],
  providers: [AuthService, JwtAuthGuard, UsersService, PasswordResetService, ResetThrottle],
  exports: [JwtModule, JwtAuthGuard, AuthService],
})
export class AuthModule {}
