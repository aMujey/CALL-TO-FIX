import { Global, Module } from '@nestjs/common';
import { AuditService } from './audit.service.js';
import { BusinessService } from './business.service.js';
import { NumberingService } from './numbering.service.js';
import { PrismaService } from './prisma.service.js';
import { StorageService } from './storage.service.js';
import { NotificationsService } from '../modules/notifications/notifications.service.js';

@Global()
@Module({
  providers: [PrismaService, AuditService, BusinessService, NumberingService, StorageService, NotificationsService],
  exports: [PrismaService, AuditService, BusinessService, NumberingService, StorageService, NotificationsService],
})
export class CoreModule {}
