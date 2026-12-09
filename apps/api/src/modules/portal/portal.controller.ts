import { Body, Controller, Get, Module, Patch } from '@nestjs/common';
import { updateProfileSchema } from '@ctf/shared';
import type { z } from 'zod';
import { conflict, CurrentUser, CustomerOnly, ZodPipe } from '../../common/http.js';
import type { RequestUser } from '../../common/request-user.js';
import { dateOnly, zonedDateString, addDays } from '../../common/time.js';
import { AuditService } from '../../core/audit.service.js';
import { PrismaService } from '../../core/prisma.service.js';

/** Customer self-service endpoints. Every query is scoped to the logged-in customer. */
@CustomerOnly()
@Controller('portal')
export class PortalController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Get('profile')
  profile(@CurrentUser() user: RequestUser) {
    return this.prisma.customer.findUniqueOrThrow({
      where: { id: user.customerId! },
      select: { id: true, code: true, name: true, mobile: true, email: true, address: true, island: true, customerType: true, companyName: true, createdAt: true },
    });
  }

  @Patch('profile')
  async update(@CurrentUser() user: RequestUser, @Body(new ZodPipe(updateProfileSchema)) body: z.infer<typeof updateProfileSchema>) {
    const before = await this.prisma.customer.findUniqueOrThrow({ where: { id: user.customerId! } });
    const clash = await this.prisma.user.findFirst({
      where: {
        businessId: user.businessId, id: { not: user.id },
        OR: [...(body.email ? [{ email: body.email }] : []), ...(body.mobile ? [{ mobile: body.mobile }] : [])],
      },
    });
    if ((body.email || body.mobile) && clash) throw conflict('This email or mobile number is already used by another account');
    const data = { ...body, ...(body.customerType === 'INDIVIDUAL' ? { companyName: null } : {}) };
    const updated = await this.prisma.$transaction(async (tx) => {
      const c = await tx.customer.update({ where: { id: before.id }, data });
      await tx.user.update({
        where: { id: user.id },
        data: { ...(body.name ? { name: body.name } : {}), ...(body.email ? { email: body.email } : {}), ...(body.mobile ? { mobile: body.mobile } : {}) },
      });
      await this.audit.log(user, { action: 'customer.profile_update', entityType: 'Customer', entityId: c.id, before, after: c }, tx);
      return c;
    });
    return updated;
  }

  /** Dashboard counters (Part 6.2), all from live data. */
  @Get('summary')
  async summary(@CurrentUser() user: RequestUser) {
    const customerId = user.customerId!;
    const biz = await this.prisma.business.findUniqueOrThrow({ where: { id: user.businessId }, select: { timezone: true } });
    const today = zonedDateString(new Date(), biz.timezone);
    const soon = dateOnly(addDays(today, 30));
    const [equipment, activeRequests, upcoming, quotations, ready, invoices, maintenance] = await Promise.all([
      this.prisma.equipment.count({ where: { customerId, isActive: true } }),
      this.prisma.serviceRequest.count({ where: { customerId, status: { notIn: ['REJECTED', 'CANCELLED', 'CONVERTED'] } } }),
      this.prisma.appointment.findMany({
        where: { customerId, status: { in: ['CONFIRMED', 'PROPOSED'] }, startsAt: { gte: new Date() } },
        orderBy: { startsAt: 'asc' }, take: 5,
        select: { id: true, number: true, startsAt: true, status: true, serviceMethod: true, serviceRequest: { select: { id: true, number: true, service: { select: { name: true } } } } },
      }),
      this.prisma.quotation.count({ where: { customerId, status: 'SENT' } }),
      this.prisma.jobCard.findMany({ where: { customerId, status: 'READY_FOR_COLLECTION' }, select: { id: true, number: true, equipment: { select: { name: true, brand: true, model: true } } } }),
      this.prisma.invoice.aggregate({ where: { customerId, status: 'ISSUED', balance: { gt: 0 } }, _sum: { balance: true }, _count: true }),
      this.prisma.maintenanceSchedule.findMany({
        where: { equipment: { customerId, isActive: true }, status: 'ACTIVE', nextDueOn: { not: null, lte: soon } },
        orderBy: { nextDueOn: 'asc' }, take: 5,
        select: { id: true, nextDueOn: true, serviceId: true, equipment: { select: { id: true, name: true, brand: true, model: true } } },
      }),
    ]);
    return {
      equipment, activeRequests, upcomingAppointments: upcoming, quotationsAwaiting: quotations, readyForCollection: ready,
      outstanding: { count: invoices._count, amount: invoices._sum.balance ?? 0 },
      maintenanceDue: maintenance,
    };
  }
}

@Module({ controllers: [PortalController] })
export class PortalModule {}
