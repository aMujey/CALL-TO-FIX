import { Controller, Get, Injectable, Module } from '@nestjs/common';
import { CurrentUser, RequirePermissions, StaffOnly } from '../../common/http.js';
import type { RequestUser } from '../../common/request-user.js';
import { addDays, zonedDateString, zonedToUtc } from '../../common/time.js';
import { PrismaService } from '../../core/prisma.service.js';
import type { JobCardStatus } from '../../generated/prisma/client.js';

const OPEN_JOBS: JobCardStatus[] = ['EQUIPMENT_RECEIVED', 'AWAITING_INSPECTION', 'INSPECTION_IN_PROGRESS', 'AWAITING_QUOTATION', 'AWAITING_CUSTOMER_APPROVAL', 'AWAITING_SPARE_PARTS', 'REPAIR_IN_PROGRESS', 'TESTING', 'QUALITY_CHECK'];

/** Every number on the dashboard is counted from live records (Part 26: no sample statistics). */
@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(user: RequestUser) {
    const businessId = user.businessId;
    const b = await this.prisma.business.findUniqueOrThrow({ where: { id: businessId } });
    const today = zonedDateString(new Date(), b.timezone);
    const dayStart = zonedToUtc(today, '00:00', b.timezone);
    const dayEnd = zonedToUtc(addDays(today, 1), '00:00', b.timezone);
    const monthStart = zonedToUtc(`${today.slice(0, 8)}01`, '00:00', b.timezone);
    const now = new Date();

    const [
      newRequests, pendingProposals, todaysAppointments, openJobs, awaitingApproval, awaitingParts, qualityCheck, readyForCollection, overdueJobs,
      jobsByStatus, unpaid, paymentsToday, paymentsMonth, lowStock, technicians, recentRequests,
    ] = await Promise.all([
      this.prisma.serviceRequest.count({ where: { businessId, status: { in: ['NEW', 'UNDER_REVIEW'] } } }),
      this.prisma.serviceRequest.count({ where: { businessId, status: 'APPOINTMENT_PROPOSED' } }),
      this.prisma.appointment.findMany({
        where: { businessId, startsAt: { gte: dayStart, lt: dayEnd }, status: { in: ['PROPOSED', 'CONFIRMED', 'CHECKED_IN', 'COMPLETED'] } },
        orderBy: { startsAt: 'asc' },
        include: {
          technician: { select: { id: true, displayName: true, color: true } },
          serviceRequest: { select: { id: true, number: true, serviceMethod: true, customer: { select: { name: true } }, service: { select: { name: true } } } },
        },
      }),
      this.prisma.jobCard.count({ where: { businessId, status: { in: OPEN_JOBS } } }),
      this.prisma.jobCard.count({ where: { businessId, status: 'AWAITING_CUSTOMER_APPROVAL' } }),
      this.prisma.jobCard.count({ where: { businessId, status: 'AWAITING_SPARE_PARTS' } }),
      this.prisma.jobCard.count({ where: { businessId, status: 'QUALITY_CHECK' } }),
      this.prisma.jobCard.count({ where: { businessId, status: 'READY_FOR_COLLECTION' } }),
      this.prisma.jobCard.count({ where: { businessId, status: { in: OPEN_JOBS }, expectedCompletionAt: { lt: now } } }),
      this.prisma.jobCard.groupBy({ by: ['status'], where: { businessId, status: { in: [...OPEN_JOBS, 'READY_FOR_COLLECTION'] } }, _count: { _all: true } }),
      this.prisma.invoice.aggregate({ where: { businessId, status: 'ISSUED', paymentStatus: { in: ['UNPAID', 'PARTIALLY_PAID'] } }, _sum: { balance: true }, _count: { _all: true } }),
      this.prisma.payment.aggregate({ where: { businessId, status: 'VALID', receivedAt: { gte: dayStart, lt: dayEnd } }, _sum: { amount: true } }),
      this.prisma.payment.aggregate({ where: { businessId, status: 'VALID', receivedAt: { gte: monthStart } }, _sum: { amount: true } }),
      this.prisma.$queryRaw<{ count: bigint }[]>`SELECT count(*)::bigint AS count FROM "InventoryItem" WHERE "businessId" = ${businessId}::uuid AND "isActive" AND "currentStock" <= "minimumStock" AND "minimumStock" > 0`,
      this.prisma.technician.findMany({
        where: { businessId, isActive: true },
        select: { id: true, displayName: true, color: true, _count: { select: { assignments: { where: { removedAt: null, jobCard: { status: { in: OPEN_JOBS } } } } } } },
        orderBy: { displayName: 'asc' },
      }),
      this.prisma.serviceRequest.findMany({
        where: { businessId, status: { in: ['NEW', 'UNDER_REVIEW'] } }, orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }], take: 8,
        select: { id: true, number: true, status: true, priority: true, createdAt: true, serviceMethod: true, customer: { select: { name: true } }, service: { select: { name: true } } },
      }),
    ]);

    return {
      today,
      currency: b.currency,
      counts: { newRequests, pendingProposals, todaysAppointments: todaysAppointments.length, openJobs, awaitingApproval, awaitingParts, qualityCheck, readyForCollection, overdueJobs, lowStock: Number(lowStock[0]?.count ?? 0), unpaidInvoices: unpaid._count._all },
      money: { outstanding: unpaid._sum.balance ?? 0, collectedToday: paymentsToday._sum.amount ?? 0, collectedThisMonth: paymentsMonth._sum.amount ?? 0 },
      jobsByStatus: jobsByStatus.map((j) => ({ status: j.status, count: j._count._all })),
      appointments: todaysAppointments,
      workload: technicians.map((t) => ({ id: t.id, displayName: t.displayName, color: t.color, openJobs: t._count.assignments })),
      recentRequests,
    };
  }
}

@StaffOnly()
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @RequirePermissions('dashboard.view')
  @Get()
  summary(@CurrentUser() user: RequestUser) {
    return this.dashboard.summary(user);
  }
}

@Module({ controllers: [DashboardController], providers: [DashboardService] })
export class DashboardModule {}
