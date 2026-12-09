import { Global, Module } from '@nestjs/common';
import { BookingService } from './booking.service.js';

@Global()
@Module({ providers: [BookingService], exports: [BookingService] })
export class BookingModule {}
