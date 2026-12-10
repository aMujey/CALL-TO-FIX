import { Body, Controller, Get, HttpCode, Injectable, Logger, Param, ParseUUIDPipe, Patch, Post, Query, type OnModuleInit } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { z } from 'zod';
import type { JobCardStatus } from '@ctf/shared';
import type { IntervalType, Prisma } from '../../generated/prisma/client.js';
import { conflict, CurrentUser, CustomerOnly, notFound, paged, RequirePermissions, skipTake, StaffOnly, validationError, ZodPipe } from '../../common/http.js';
import type { RequestUser } from '../../common/request-user.js';
import { addDays, addMonths, dateOnly, zonedDateString } from '../../common/time.js';
import { AuditService } from '../../core/audit.service.js';
import { BusinessService } from '../../core/business.service.js';
import { PrismaService, type Tx } from '../../core/prisma.service.js';
import { qbool } from '../job-cards/job-cards.controller.js';
import { JobHooks } from '../job-cards/job-hooks.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { equipmentLabel } from '../service-requests/service-requests.service.js';

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const iso = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);
const METER_UNIT: Partial<Record<IntervalType, string>> = { MILEAGE_KM: 'km', RUNNING_HOURS: 'hours' };
const EXPIRY_NOTICE_DAYS = 14;

const warrantySchema = z
  .object({
    type: z.enum(['LABOUR', 'PART', 'PACKAGE']),
    startsOn: dateStr,
    endsOn: dateStr,
    coveredComponents: z.string().trim().min(2, 'Say what is covered').max(2000),
    conditions: z.string().trim().max(4000).optional().default(''),
  })
  .refine((v) => v.endsOn >= v.startsOn, { message: 'The end date must be after the start date', path: ['endsOn'] });
const warrantyListSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  status: z.enum(['ACTIVE', 'EXPIRED', 'VOID']).optional(),
  expiringWithinDays: z.coerce.number().int().min(0).max(365).optional(),
  q: z.string().trim().max(100).optional(),
  equipmentId: z.uuid().optional(),
});
const claimListSchema = z.object({ status: z.string().max(100).optional() });
const reviewSchema = z.object({
  status: z.enum(['UNDER_REVIEW', 'APPROVED', 'REJECTED']),
  notes: z.string().trim().max(2000).optional().default(''),
}).refine((v) => v.status === 'UNDER_REVIEW' || v.notes.length >= 3, { message: 'Explain the decision', path: ['notes'] });

const planSchema = z.object({
  name: z.string().trim().min(3).max(150),
  equipmentCategoryId: z.uuid().nullable().optional(),
  serviceId: z.uuid('Choose a service'),
  intervalType: z.enum(['DAYS', 'MONTHS', 'MILEAGE_KM', 'RUNNING_HOURS']),
  intervalValue: z.number().int().min(1).max(1_000_000),
  reminderLeadDays: z.number().int().min(0).max(90).optional().default(7),
  autoApply: z.boolean().optional().default(true),
  isActive: z.boolean().optional().default(true),
});
const scheduleSchema = z.object({
  equipmentId: z.uuid('Choose the equipment'),
  serviceId: z.uuid('Choose a service'),
  intervalType: z.enum(['DAYS', 'MONTHS', 'MILEAGE_KM', 'RUNNING_HOURS']),
  intervalValue: z.number().int().min(1).max(1_000_000),
  reminderLeadDays: z.number().int().min(0).max(90).optional().default(7),
  nextDueOn: dateStr.nullable().optional(),
  nextDueMeter: z.number().int().min(0).nullable().optional(),
});
const scheduleUpdateSchema = z.object({
  status: z.enum(['ACTIVE', 'PAUSED', 'ENDED']).optional(),
  intervalValue: z.number().int().min(1).max(1_000_000).optional(),
  reminderLeadDays: z.number().int().min(0).max(90).optional(),
  nextDueOn: dateStr.nullable().optional(),
  nextDueMeter: z.number().int().min(0).nullable().optional(),
});
const scheduleListSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  status: z.enum(['ACTIVE', 'PAUSED', 'ENDED']).optional(),
  dueWithinDays: z.coerce.number().int().min(0).max(365).optional(),
  overdue: qbool.optional(),
  equipmentId: z.uuid().optional(),
  q: z.string().trim().max(100).optional(),
});

function nextDue(type: IntervalType, value: number, fromDate: string, meter: number | null) {
  if (type === 'DAYS') return { nextDueOn: dateOnly(addDays(fromDate, value)), nextDueMeter: null };
  if (type === 'MONTHS') return { nextDueOn: dateOnly(addMonths(fromDate, value)), nextDueMeter: null };
  return { nextDueOn: null, nextDueMeter: meter != null ? meter + value : null };
}

/** Warranties, warranty claims and preventive maintenance: what happens after a job is delivered. */
@Injectable()
export class AftercareService implements OnModuleInit {
  private readonly logger = new Logger('Aftercare');
  constructor(
    private readonly prisma: PrismaService,
    private readonly hooks: JobHooks,
    private readonly audit: AuditService,
    private readonly business: BusinessService,
    private readonly notifications: NotificationsService,
  ) {}

  onModuleInit() {
    this.hooks.register((tx, user, jobId, _from, to) => this.onJobStatus(tx, user, jobId, to));
  }

  private async onJobStatus(tx: Tx, user: RequestUser, jobId: string, to: JobCardStatus) {
    if (to !== 'DELIVERED') return;
    const job = await tx.jobCard.findUniqueOrThrow({ where: { id: jobId }, include: { service: true, equipment: true, parts: { where: { returnedAt: null } }, warranties: true } });
    const b = await tx.business.findUniqueOrThrow({ where: { id: job.businessId } });
    const today = zonedDateString(new Date(), b.timezone);
    const setting = async (key: string, fallback: number) => {
      const s = await tx.setting.findUnique({ where: { businessId_key: { businessId: job.businessId, key } } });
      return (s?.value as number | undefined) ?? fallback;
    };

    // 1. Warranties (Part 15): labour on the service, parts on what was fitted.
    if (!job.warranties.length) {
      const labourDays = job.service.warrantyDays ?? (await setting('warranty.defaultLabourDays', 30));
      const partsDays = await setting('warranty.defaultPartsDays', 90);
      const base = { businessId: job.businessId, jobCardId: job.id, customerId: job.customerId, equipmentId: job.equipmentId, startsOn: dateOnly(today), createdById: user.id };
      if (labourDays > 0) {
        await tx.warranty.create({ data: { ...base, type: 'LABOUR', endsOn: dateOnly(addDays(today, labourDays)), coveredComponents: `Workmanship: ${job.service.name}${job.workPerformed ? ` (${job.workPerformed.slice(0, 300)})` : ''}`, conditions: 'Covers faults caused by the work carried out on this job. Does not cover physical damage, misuse, water or power-surge damage, or unrelated faults.' } });
      }
      if (partsDays > 0 && job.parts.length) {
        const list = job.parts.map((p) => `${Number(p.quantity)} × ${p.description}`).join(', ');
        await tx.warranty.create({ data: { ...base, type: 'PART', endsOn: dateOnly(addDays(today, partsDays)), coveredComponents: list.slice(0, 2000), conditions: 'Covers manufacturing defects of the parts fitted on this job.' } });
      }
    }

    // 2. Meter reading taken at receiving updates the equipment record.
    const meter = job.meterReadingIn ?? job.equipment.meterReading ?? null;
    if (job.meterReadingIn != null && (job.equipment.meterReading == null || job.meterReadingIn > job.equipment.meterReading)) {
      await tx.equipment.update({ where: { id: job.equipmentId }, data: { meterReading: job.meterReadingIn } });
    }

    // 3. Maintenance (Part 16): ensure schedules from auto-apply plans, then roll every schedule for this service forward.
    const plans = await tx.maintenancePlan.findMany({
      where: { businessId: job.businessId, serviceId: job.serviceId, isActive: true, autoApply: true, OR: [{ equipmentCategoryId: null }, { equipmentCategoryId: job.equipment.categoryId }] },
    });
    for (const p of plans) {
      const exists = await tx.maintenanceSchedule.findFirst({ where: { equipmentId: job.equipmentId, planId: p.id } });
      if (!exists) {
        await tx.maintenanceSchedule.create({
          data: { businessId: job.businessId, equipmentId: job.equipmentId, planId: p.id, serviceId: p.serviceId, intervalType: p.intervalType, intervalValue: p.intervalValue, reminderLeadDays: p.reminderLeadDays },
        });
      }
    }
    const schedules = await tx.maintenanceSchedule.findMany({ where: { equipmentId: job.equipmentId, serviceId: job.serviceId, status: 'ACTIVE' } });
    for (const s of schedules) {
      await tx.maintenanceSchedule.update({
        where: { id: s.id },
        data: { lastServiceOn: dateOnly(today), lastMeter: meter, ...nextDue(s.intervalType, s.intervalValue, today, meter), lastRemindedAt: null },
      });
    }
  }

  // ── Warranties ──
  async listWarranties(user: RequestUser, q: z.infer<typeof warrantyListSchema>) {
    const b = await this.business.get(user.businessId);
    const today = zonedDateString(new Date(), b.timezone);
    const where: Prisma.WarrantyWhereInput = {
      businessId: user.businessId,
      ...(user.kind === 'CUSTOMER' ? { customerId: user.customerId ?? '', status: { not: 'VOID' } } : {}),
      ...(q.status ? { status: q.status } : {}),
      ...(q.equipmentId ? { equipmentId: q.equipmentId } : {}),
      ...(q.expiringWithinDays != null ? { status: 'ACTIVE', endsOn: { gte: dateOnly(today), lte: dateOnly(addDays(today, q.expiringWithinDays)) } } : {}),
      ...(q.q ? { OR: [{ jobCard: { number: { contains: q.q, mode: 'insensitive' } } }, { customer: { name: { contains: q.q, mode: 'insensitive' } } }, { equipment: { serialNumber: { contains: q.q, mode: 'insensitive' } } }, { coveredComponents: { contains: q.q, mode: 'insensitive' } }] } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.warranty.findMany({
        where, orderBy: { endsOn: 'asc' }, ...skipTake(q.page, q.pageSize),
        include: {
          jobCard: { select: { id: true, number: true } }, customer: { select: { id: true, name: true, mobile: true } },
          equipment: { select: { id: true, code: true, name: true, brand: true, model: true, serialNumber: true, category: { select: { name: true } } } },
          _count: { select: { claims: true } },
        },
      }),
      this.prisma.warranty.count({ where }),
    ]);
    return paged(items.map((w) => ({ ...w, equipmentName: equipmentLabel(w.equipment) })), total, q.page, q.pageSize);
  }

  async createWarranty(user: RequestUser, jobId: string, input: z.infer<typeof warrantySchema>) {
    const job = await this.prisma.jobCard.findFirst({ where: { id: jobId, businessId: user.businessId } });
    if (!job) throw notFound('Job card');
    if (job.status === 'CANCELLED') throw conflict('This job was cancelled');
    const w = await this.prisma.$transaction(async (tx) => {
      const created = await tx.warranty.create({
        data: { businessId: user.businessId, jobCardId: jobId, customerId: job.customerId, equipmentId: job.equipmentId, type: input.type, startsOn: dateOnly(input.startsOn), endsOn: dateOnly(input.endsOn), coveredComponents: input.coveredComponents, conditions: input.conditions, createdById: user.id },
      });
      await this.audit.log(user, { action: 'warranty.create', entityType: 'Warranty', entityId: created.id, after: created }, tx);
      return created;
    });
    return w;
  }

  async voidWarranty(user: RequestUser, id: string, reason: string) {
    const w = await this.prisma.warranty.findFirst({ where: { id, businessId: user.businessId } });
    if (!w) throw notFound('Warranty');
    if (w.status === 'VOID') throw conflict('This warranty is already void');
    await this.prisma.$transaction(async (tx) => {
      await tx.warranty.update({ where: { id }, data: { status: 'VOID' } });
      await this.audit.statusChange(user, user.businessId, 'Warranty', id, w.status, 'VOID', reason, tx);
      await this.audit.log(user, { action: 'warranty.void', entityType: 'Warranty', entityId: id, after: { reason } }, tx);
    });
    return { ok: true };
  }

  listClaims(user: RequestUser, status?: string) {
    return this.prisma.warrantyClaim.findMany({
      where: { businessId: user.businessId, ...(status ? { status: { in: status.split(',') as never } } : {}) },
      orderBy: { createdAt: 'desc' }, take: 200,
      include: {
        warranty: { select: { id: true, type: true, startsOn: true, endsOn: true, coveredComponents: true, jobCard: { select: { id: true, number: true } } } },
        serviceRequest: { select: { id: true, number: true, problemDescription: true, createdAt: true, customer: { select: { name: true } }, jobCard: { select: { id: true, number: true } }, equipment: { select: { name: true, brand: true, model: true, serialNumber: true, category: { select: { name: true } } } } } },
      },
    });
  }

  async reviewClaim(user: RequestUser, id: string, input: z.infer<typeof reviewSchema>) {
    const claim = await this.prisma.warrantyClaim.findFirst({ where: { id, businessId: user.businessId }, include: { serviceRequest: { include: { jobCard: true } } } });
    if (!claim) throw notFound('Warranty claim');
    if (['APPROVED', 'REJECTED'].includes(claim.status)) throw conflict('This claim has already been decided');
    await this.prisma.$transaction(async (tx) => {
      await tx.warrantyClaim.update({ where: { id }, data: { status: input.status, decisionNotes: input.notes, reviewedById: user.id, reviewedAt: new Date() } });
      const job = claim.serviceRequest.jobCard;
      if (job && input.status === 'APPROVED') {
        await tx.jobCard.update({ where: { id: job.id }, data: { isWarrantyJob: true } });
        await tx.jobActivity.create({ data: { businessId: user.businessId, jobCardId: job.id, userId: user.id, type: 'WARRANTY', message: 'Warranty claim approved: this repair is covered by warranty', isPublic: true } });
      }
      if (job && input.status === 'REJECTED') {
        const others = await tx.warrantyClaim.count({ where: { serviceRequestId: claim.serviceRequestId, id: { not: id }, status: 'APPROVED' } });
        if (!others) await tx.jobCard.update({ where: { id: job.id }, data: { isWarrantyJob: false } });
        await tx.jobActivity.create({ data: { businessId: user.businessId, jobCardId: job.id, userId: user.id, type: 'WARRANTY', message: `Warranty claim not accepted: ${input.notes}`, isPublic: true } });
      }
      if (!job && input.status === 'REJECTED') await tx.serviceRequest.update({ where: { id: claim.serviceRequestId }, data: { warrantyFlag: false } });
      await this.audit.statusChange(user, user.businessId, 'WarrantyClaim', id, claim.status, input.status, input.notes, tx);
    });
    return this.prisma.warrantyClaim.findUniqueOrThrow({ where: { id } });
  }

  // ── Maintenance ──
  listPlans(user: RequestUser) {
    return this.prisma.maintenancePlan.findMany({
      where: { businessId: user.businessId }, orderBy: { name: 'asc' },
      include: { service: { select: { id: true, name: true } }, equipmentCategory: { select: { id: true, name: true } }, _count: { select: { schedules: true } } },
    });
  }

  private async checkRefs(businessId: string, serviceId: string, categoryId?: string | null) {
    const svc = await this.prisma.service.findFirst({ where: { id: serviceId, businessId } });
    if (!svc) throw validationError({ serviceId: 'Service not found' });
    if (categoryId && !(await this.prisma.equipmentCategory.findFirst({ where: { id: categoryId, businessId } }))) throw validationError({ equipmentCategoryId: 'Category not found' });
  }

  async savePlan(user: RequestUser, id: string | null, input: z.infer<typeof planSchema>) {
    await this.checkRefs(user.businessId, input.serviceId, input.equipmentCategoryId);
    const data = { ...input, equipmentCategoryId: input.equipmentCategoryId ?? null };
    if (id) {
      const before = await this.prisma.maintenancePlan.findFirst({ where: { id, businessId: user.businessId } });
      if (!before) throw notFound('Maintenance plan');
      const p = await this.prisma.maintenancePlan.update({ where: { id }, data });
      await this.audit.log(user, { action: 'maintenance_plan.update', entityType: 'MaintenancePlan', entityId: id, before, after: p });
      return p;
    }
    const p = await this.prisma.maintenancePlan.create({ data: { businessId: user.businessId, ...data } });
    await this.audit.log(user, { action: 'maintenance_plan.create', entityType: 'MaintenancePlan', entityId: p.id, after: p });
    return p;
  }

  async listSchedules(user: RequestUser, q: z.infer<typeof scheduleListSchema>) {
    const b = await this.business.get(user.businessId);
    const today = zonedDateString(new Date(), b.timezone);
    const where: Prisma.MaintenanceScheduleWhereInput = {
      businessId: user.businessId,
      ...(user.kind === 'CUSTOMER' ? { equipment: { customerId: user.customerId ?? '' }, status: { not: 'ENDED' } } : {}),
      ...(q.status ? { status: q.status } : {}),
      ...(q.equipmentId ? { equipmentId: q.equipmentId } : {}),
      ...(q.dueWithinDays != null ? { status: 'ACTIVE', nextDueOn: { lte: dateOnly(addDays(today, q.dueWithinDays)) } } : {}),
      ...(q.overdue ? { status: 'ACTIVE', nextDueOn: { lt: dateOnly(today) } } : {}),
      ...(q.q && user.kind === 'STAFF' ? { OR: [{ equipment: { customer: { name: { contains: q.q, mode: 'insensitive' } } } }, { equipment: { serialNumber: { contains: q.q, mode: 'insensitive' } } }, { equipment: { code: { contains: q.q, mode: 'insensitive' } } }] } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.maintenanceSchedule.findMany({
        where, orderBy: [{ nextDueOn: { sort: 'asc', nulls: 'last' } }], ...skipTake(q.page, q.pageSize),
        include: {
          plan: { select: { id: true, name: true } },
          equipment: { select: { id: true, code: true, name: true, brand: true, model: true, serialNumber: true, meterReading: true, category: { select: { name: true } }, customer: { select: { id: true, name: true, mobile: true } } } },
        },
      }),
      this.prisma.maintenanceSchedule.count({ where }),
    ]);
    const services = await this.prisma.service.findMany({ where: { id: { in: [...new Set(items.map((i) => i.serviceId))] } }, select: { id: true, name: true } });
    const svc = new Map(services.map((s) => [s.id, s]));
    return paged(items.map((s) => ({
      ...s, service: svc.get(s.serviceId) ?? null, equipmentName: equipmentLabel(s.equipment), meterUnit: METER_UNIT[s.intervalType] ?? null,
      isOverdue: s.status === 'ACTIVE' && ((s.nextDueOn != null && iso(s.nextDueOn)! < today) || (s.nextDueMeter != null && s.equipment.meterReading != null && s.equipment.meterReading >= s.nextDueMeter)),
    })), total, q.page, q.pageSize);
  }

  async createSchedule(user: RequestUser, input: z.infer<typeof scheduleSchema>) {
    await this.checkRefs(user.businessId, input.serviceId);
    const eq = await this.prisma.equipment.findFirst({ where: { id: input.equipmentId, businessId: user.businessId } });
    if (!eq) throw validationError({ equipmentId: 'Equipment not found' });
    const b = await this.business.get(user.businessId);
    const today = zonedDateString(new Date(), b.timezone);
    const due = input.nextDueOn || input.nextDueMeter != null
      ? { nextDueOn: input.nextDueOn ? dateOnly(input.nextDueOn) : null, nextDueMeter: input.nextDueMeter ?? null }
      : nextDue(input.intervalType, input.intervalValue, today, eq.meterReading);
    const s = await this.prisma.maintenanceSchedule.create({
      data: { businessId: user.businessId, equipmentId: eq.id, serviceId: input.serviceId, intervalType: input.intervalType, intervalValue: input.intervalValue, reminderLeadDays: input.reminderLeadDays, ...due },
    });
    await this.audit.log(user, { action: 'maintenance_schedule.create', entityType: 'MaintenanceSchedule', entityId: s.id, after: s });
    return s;
  }

  async updateSchedule(user: RequestUser, id: string, input: z.infer<typeof scheduleUpdateSchema>) {
    const before = await this.prisma.maintenanceSchedule.findFirst({ where: { id, businessId: user.businessId } });
    if (!before) throw notFound('Maintenance schedule');
    const data: Prisma.MaintenanceScheduleUpdateInput = {
      ...(input.status ? { status: input.status } : {}),
      ...(input.intervalValue ? { intervalValue: input.intervalValue } : {}),
      ...(input.reminderLeadDays != null ? { reminderLeadDays: input.reminderLeadDays } : {}),
      ...(input.nextDueOn !== undefined ? { nextDueOn: input.nextDueOn ? dateOnly(input.nextDueOn) : null, lastRemindedAt: null } : {}),
      ...(input.nextDueMeter !== undefined ? { nextDueMeter: input.nextDueMeter, lastRemindedAt: null } : {}),
    };
    const s = await this.prisma.maintenanceSchedule.update({ where: { id }, data });
    await this.audit.log(user, { action: 'maintenance_schedule.update', entityType: 'MaintenanceSchedule', entityId: id, before, after: s });
    return s;
  }

  /**
   * Daily reminders: maintenance due, warranties ending soon, and expiring old warranties.
   * Safe to run more than once: each reminder is sent once per due date.
   */
  @Cron('0 3 * * *', { name: 'aftercare-reminders' }) // 08:00 Maldives time
  async cronReminders() {
    const businesses = await this.prisma.business.findMany({ select: { id: true } });
    for (const b of businesses) {
      try {
        await this.runReminders(b.id);
      } catch (e) {
        this.logger.error(`Reminders failed for ${b.id}: ${(e as Error).message}`);
      }
    }
  }

  async runReminders(businessId: string, now = new Date()) {
    const b = await this.business.get(businessId);
    const today = zonedDateString(now, b.timezone);
    const expired = await this.prisma.warranty.updateMany({ where: { businessId, status: 'ACTIVE', endsOn: { lt: dateOnly(today) } }, data: { status: 'EXPIRED' } });

    let warrantyReminders = 0;
    const ending = await this.prisma.warranty.findMany({
      where: { businessId, status: 'ACTIVE', expiryNotifiedAt: null, endsOn: { lte: dateOnly(addDays(today, EXPIRY_NOTICE_DAYS)) } },
      include: { customer: true, equipment: { include: { category: true } } },
    });
    for (const w of ending) {
      await this.notifications.emit({
        businessId, event: 'warranty.expiring', customerId: w.customerId, link: '/portal/warranties', dedupeKey: `warranty.expiring:${w.id}`,
        vars: { customerName: w.customer.name, equipmentName: equipmentLabel(w.equipment), warrantyType: w.type.toLowerCase(), endsOn: iso(w.endsOn) },
      });
      await this.prisma.warranty.update({ where: { id: w.id }, data: { expiryNotifiedAt: now } });
      warrantyReminders++;
    }

    let maintenanceReminders = 0;
    const active = await this.prisma.maintenanceSchedule.findMany({
      where: { businessId, status: 'ACTIVE', lastRemindedAt: null, OR: [{ nextDueOn: { not: null } }, { nextDueMeter: { not: null } }] },
      include: { equipment: { include: { category: true, customer: true } } },
    });
    const services = new Map((await this.prisma.service.findMany({ where: { businessId }, select: { id: true, name: true } })).map((s) => [s.id, s.name]));
    for (const s of active) {
      let dueText: string | null = null;
      if (s.nextDueOn && iso(s.nextDueOn)! <= addDays(today, s.reminderLeadDays)) {
        dueText = iso(s.nextDueOn)! < today ? `since ${iso(s.nextDueOn)}` : `on ${iso(s.nextDueOn)}`;
      } else if (s.nextDueMeter != null && s.equipment.meterReading != null && s.equipment.meterReading >= s.nextDueMeter - Math.ceil(s.intervalValue * 0.1)) {
        dueText = `at ${s.nextDueMeter.toLocaleString('en-US')} ${METER_UNIT[s.intervalType]}`;
      }
      if (!dueText) continue;
      await this.notifications.emit({
        businessId, event: 'maintenance.due', customerId: s.equipment.customerId, link: '/portal/maintenance',
        dedupeKey: `maintenance.due:${s.id}:${iso(s.nextDueOn) ?? s.nextDueMeter}`,
        vars: { customerName: s.equipment.customer.name, serviceName: services.get(s.serviceId) ?? 'Maintenance', equipmentName: equipmentLabel(s.equipment), dueText },
      });
      await this.prisma.maintenanceSchedule.update({ where: { id: s.id }, data: { lastRemindedAt: now } });
      maintenanceReminders++;
    }
    return { expiredWarranties: expired.count, warrantyReminders, maintenanceReminders };
  }
}

@StaffOnly()
@Controller()
export class AftercareController {
  constructor(private readonly aftercare: AftercareService) {}

  @RequirePermissions('warranties.manage')
  @Get('warranties')
  warranties(@CurrentUser() user: RequestUser, @Query(new ZodPipe(warrantyListSchema)) q: z.infer<typeof warrantyListSchema>) {
    return this.aftercare.listWarranties(user, q);
  }

  @RequirePermissions('warranties.manage')
  @Post('jobs/:id/warranties')
  createWarranty(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(warrantySchema)) body: z.infer<typeof warrantySchema>) {
    return this.aftercare.createWarranty(user, id, body);
  }

  @RequirePermissions('warranties.manage')
  @HttpCode(200)
  @Post('warranties/:id/void')
  voidWarranty(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(z.object({ reason: z.string().trim().min(3, 'Give a reason').max(1000) }))) body: { reason: string }) {
    return this.aftercare.voidWarranty(user, id, body.reason);
  }

  @RequirePermissions('warranties.manage')
  @Get('warranty-claims')
  claims(@CurrentUser() user: RequestUser, @Query(new ZodPipe(claimListSchema)) q: z.infer<typeof claimListSchema>) {
    return this.aftercare.listClaims(user, q.status);
  }

  @RequirePermissions('warranties.manage')
  @HttpCode(200)
  @Post('warranty-claims/:id/review')
  review(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(reviewSchema)) body: z.infer<typeof reviewSchema>) {
    return this.aftercare.reviewClaim(user, id, body);
  }

  @RequirePermissions('maintenance.manage')
  @Get('maintenance/plans')
  plans(@CurrentUser() user: RequestUser) {
    return this.aftercare.listPlans(user);
  }

  @RequirePermissions('maintenance.manage')
  @Post('maintenance/plans')
  createPlan(@CurrentUser() user: RequestUser, @Body(new ZodPipe(planSchema)) body: z.infer<typeof planSchema>) {
    return this.aftercare.savePlan(user, null, body);
  }

  @RequirePermissions('maintenance.manage')
  @Patch('maintenance/plans/:id')
  updatePlan(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(planSchema)) body: z.infer<typeof planSchema>) {
    return this.aftercare.savePlan(user, id, body);
  }

  @RequirePermissions('maintenance.manage')
  @Get('maintenance/schedules')
  schedules(@CurrentUser() user: RequestUser, @Query(new ZodPipe(scheduleListSchema)) q: z.infer<typeof scheduleListSchema>) {
    return this.aftercare.listSchedules(user, q);
  }

  @RequirePermissions('maintenance.manage')
  @Post('maintenance/schedules')
  createSchedule(@CurrentUser() user: RequestUser, @Body(new ZodPipe(scheduleSchema)) body: z.infer<typeof scheduleSchema>) {
    return this.aftercare.createSchedule(user, body);
  }

  @RequirePermissions('maintenance.manage')
  @Patch('maintenance/schedules/:id')
  updateSchedule(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(scheduleUpdateSchema)) body: z.infer<typeof scheduleUpdateSchema>) {
    return this.aftercare.updateSchedule(user, id, body);
  }

  /** Runs the daily reminder pass now (also used when the scheduler is disabled). */
  @RequirePermissions('maintenance.manage')
  @HttpCode(200)
  @Post('maintenance/run-reminders')
  run(@CurrentUser() user: RequestUser) {
    return this.aftercare.runReminders(user.businessId);
  }
}

@CustomerOnly()
@Controller('portal')
export class PortalAftercareController {
  constructor(private readonly aftercare: AftercareService) {}

  @Get('warranties')
  warranties(@CurrentUser() user: RequestUser, @Query(new ZodPipe(warrantyListSchema)) q: z.infer<typeof warrantyListSchema>) {
    return this.aftercare.listWarranties(user, q);
  }

  @Get('maintenance')
  maintenance(@CurrentUser() user: RequestUser, @Query(new ZodPipe(scheduleListSchema)) q: z.infer<typeof scheduleListSchema>) {
    return this.aftercare.listSchedules(user, q);
  }
}
