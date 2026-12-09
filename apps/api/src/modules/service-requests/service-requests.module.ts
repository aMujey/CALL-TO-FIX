import { Module } from '@nestjs/common';
import { ServiceRequestsController } from './service-requests.controller.js';
import { ServiceRequestsService } from './service-requests.service.js';
import { WorkshopRequestsController, WorkshopRequestsService } from './workshop-requests.controller.js';

@Module({
  controllers: [ServiceRequestsController, WorkshopRequestsController],
  providers: [ServiceRequestsService, WorkshopRequestsService],
  exports: [ServiceRequestsService, WorkshopRequestsService],
})
export class ServiceRequestsModule {}
