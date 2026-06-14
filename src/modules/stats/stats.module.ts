import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { StatsController } from './stats.controller';
import { StatsService } from './stats.service';
import { MetricsService } from './metrics.service';
import { MetricsInterceptor } from './metrics.interceptor';
import { Session } from '../session/entities/session.entity';
import { Message } from '../message/entities/message.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Session, Message], 'data')],
  controllers: [StatsController],
  providers: [
    StatsService,
    MetricsService,
    {
      provide: APP_INTERCEPTOR,
      useClass: MetricsInterceptor,
    },
  ],
  exports: [StatsService, MetricsService],
})
export class StatsModule {}
