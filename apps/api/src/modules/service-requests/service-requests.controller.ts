import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { availabilityQuerySchema, paginationSchema, serviceRequestSchema, type ServiceRequestInput } from '@ctf/shared';
import { CurrentUser, CustomerOnly, Public, ZodPipe } from '../../common/http.js';
import type { RequestUser } from '../../common/request-user.js';
import { BusinessService } from '../../core/business.service.js';
import { BookingService } from '../booking/booking.service.js';
import { ServiceRequestsService } from './service-requests.service.js';

const listSchema = paginationSchema.extend({
  status: z.string().max(300).optional(),
  customerId: z.string().uuid().optional(),
  equipmentId: z.string().uuid().optional(),
  active: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
});
const cancelSchema = z.object({ reason: z.string().trim().max(500).optional().default('') });
const respondSchema = z.object({ accept: z.boolean(), comment: z.string().trim().max(500).optional().default('') });

@Controller()
export class ServiceRequestsController {
  constructor(
    private readonly requests: ServiceRequestsService,
    private readonly booking: BookingService,
    private readonly business: BusinessService,
  ) {}

  /** Public so visitors can see open slots before registering. */
  @Public()
  @Get('booking/availability')
  async availability(@Query(new ZodPipe(availabilityQuerySchema)) q: z.infer<typeof availabilityQuerySchema>, @CurrentUser() user?: RequestUser) {
    const businessId = user?.businessId ?? (await this.business.defaultBusinessId());
    return this.booking.availability(businessId, q);
  }

  @CustomerOnly()
  @Post('service-requests')
  create(@CurrentUser() user: RequestUser, @Body(new ZodPipe(serviceRequestSchema)) body: ServiceRequestInput) {
    return this.requests.create(user, body, { customerId: user.customerId!, source: 'PORTAL' });
  }

  @Get('service-requests')
  list(@CurrentUser() user: RequestUser, @Query(new ZodPipe(listSchema)) q: z.infer<typeof listSchema>) {
    return this.requests.list(user, q);
  }

  @Get('service-requests/:id')
  get(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.requests.get(user, id);
  }

  @CustomerOnly()
  @HttpCode(200)
  @Post('service-requests/:id/cancel')
  cancel(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(cancelSchema)) body: z.infer<typeof cancelSchema>) {
    return this.requests.cancelByCustomer(user, id, body.reason);
  }

  @CustomerOnly()
  @HttpCode(200)
  @Post('appointments/:id/respond')
  respond(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(respondSchema)) body: z.infer<typeof respondSchema>) {
    return this.requests.respondToProposal(user, id, body.accept, body.comment);
  }
}
