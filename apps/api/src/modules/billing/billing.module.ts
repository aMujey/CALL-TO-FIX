import { Module } from '@nestjs/common';
import { BillingController, BillingService, PortalBillingController } from './billing.js';

@Module({ controllers: [BillingController, PortalBillingController], providers: [BillingService], exports: [BillingService] })
export class BillingModule {}
