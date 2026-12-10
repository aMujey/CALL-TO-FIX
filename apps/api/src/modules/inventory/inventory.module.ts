import { Module } from '@nestjs/common';
import { JobCardsModule } from '../job-cards/job-cards.module.js';
import { InventoryController, InventoryService } from './inventory.js';
import { JobPartsController, JobPartsService } from './job-parts.js';
import { StockService } from './stock.service.js';

@Module({
  imports: [JobCardsModule],
  controllers: [InventoryController, JobPartsController],
  providers: [StockService, InventoryService, JobPartsService],
  exports: [StockService],
})
export class InventoryModule {}
