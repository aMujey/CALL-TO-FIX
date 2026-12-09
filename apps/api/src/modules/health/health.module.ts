import { Controller, Get, Module } from '@nestjs/common';
import { Public } from '../../common/http.js';
import { PrismaService } from '../../core/prisma.service.js';

@Controller('health')
class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  async health() {
    await this.prisma.$queryRaw`SELECT 1`;
    return { status: 'ok', time: new Date().toISOString() };
  }
}

@Module({ controllers: [HealthController] })
export class HealthModule {}
