import { Module } from '@nestjs/common';
import { JobCardsModule } from '../job-cards/job-cards.module.js';
import { AftercareController, AftercareService, PortalAftercareController } from './aftercare.js';

@Module({ imports: [JobCardsModule], controllers: [AftercareController, PortalAftercareController], providers: [AftercareService] })
export class AftercareModule {}
