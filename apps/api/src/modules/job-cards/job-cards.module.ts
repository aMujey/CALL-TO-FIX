import { Module } from '@nestjs/common';
import { InspectionsController, InspectionsService } from './inspections.js';
import { JobCardsController, PortalJobsController } from './job-cards.controller.js';
import { JobCardsService } from './job-cards.service.js';
import { JobHooks } from './job-hooks.service.js';
import { PortalQuotationsController, QuotationsController, QuotationsService } from './quotations.js';

@Module({
  controllers: [JobCardsController, PortalJobsController, InspectionsController, QuotationsController, PortalQuotationsController],
  providers: [JobCardsService, JobHooks, InspectionsService, QuotationsService],
  exports: [JobCardsService, JobHooks, QuotationsService],
})
export class JobCardsModule {}
