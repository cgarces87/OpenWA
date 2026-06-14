import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { StatsService } from './stats.service';
import { MetricsService } from './metrics.service';
import { StatsQueryDto } from './dto/stats-query.dto';
import { CurrentPrincipal } from '../auth/decorators/auth.decorators';
import type { Principal } from '../auth/principal';

@ApiTags('Statistics')
@ApiBearerAuth()
@Controller('stats')
export class StatsController {
  constructor(
    private readonly statsService: StatsService,
    private readonly metrics: MetricsService,
  ) {}

  @Get('overview')
  @ApiOperation({ summary: 'Get overall statistics' })
  async getOverview() {
    return this.statsService.getOverview();
  }

  @Get('dashboard')
  @ApiOperation({ summary: 'Dashboard counters: messages today + API calls (24h)' })
  async getDashboard(@CurrentPrincipal() principal?: Principal): Promise<{ messagesToday: number; apiCalls24h: number }> {
    const messagesToday = await this.statsService.getMessagesToday(principal?.allowedSessions ?? null);
    return { messagesToday, apiCalls24h: this.metrics.last24h() };
  }

  @Get('messages')
  @ApiOperation({ summary: 'Get message statistics with time series' })
  async getMessageStats(@Query() query: StatsQueryDto) {
    return this.statsService.getMessageStats(query.period || '24h');
  }

  @Get('sessions/:sessionId')
  @ApiOperation({ summary: 'Get statistics for a specific session' })
  async getSessionStats(@Param('sessionId') sessionId: string) {
    return this.statsService.getSessionStats(sessionId);
  }
}
