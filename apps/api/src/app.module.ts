import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AllExceptionsFilter } from './common/http.js';
import { config } from './core/config.js';
import { CoreModule } from './core/core.module.js';
import { AuthGuard } from './modules/auth/auth.guard.js';
import { FEATURE_MODULES } from './modules/index.js';

@Module({
  imports: [
    CoreModule,
    ThrottlerModule.forRoot({ throttlers: [{ name: 'default', ttl: 60_000, limit: config().RATE_LIMIT_PER_MIN }] }),
    ...(config().DISABLE_SCHEDULER ? [] : [ScheduleModule.forRoot()]),
    ...FEATURE_MODULES,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
