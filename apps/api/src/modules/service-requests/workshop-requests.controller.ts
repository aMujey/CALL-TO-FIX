import { Body, Controller, Get, HttpCode, Injectable, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { BLOCKING_APPOINTMENT_STATUSES, serviceRequestSchema } from '@ctf/shared';
import type { AppointmentStatus, ServiceMethod } from '../../generated/prisma/client.js';
import { badRequest, conflict, CurrentUser, notFound, RequirePermissions, StaffOnly, validationError, ZodPipe } from '../../common/http.js';
import type { RequestUser } from '../../common/request-user.js';
import { formatZoned } from '../../common/time.js';
import { AuditService } from '../../core/audit.service.js';
import { NumberingService } from '../../core/numbering.service.js';
import { PrismaService, type Tx } from '../../core/prisma.service.js';
import { BookingService } from '../booking/booking.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { equipmentLabel, ServiceRequestsService } from './service-requests.service.js';

const manualSchema = serviceRequestSchema.extend({
  customerId: z.string().uuid(),
  source: z.enum(['PHONE', 'WALK_IN', 'WHATSAPP', 'EMAIL']).default('PHONE'),
  priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'EMERGENCY']).default('NORMAL'),
});
const reasonSchema = z.object({ reason: z.string().trim().min(3, 'Give a reason').max(500) });
const optionalReason = z.object({ note: z.string().trim().max(500).optional().default('') });
const assignSchema = z.object({ userId: z.string().uuid().nullable() });
const timeSchema = z.object({
  startsAt: z.iso.datetime({ offset: true }),
  technicianId: z.string().uuid().optional(),
  notes: z.string().trim().max(500).optional().default(''),
  /** Allow a time outside normal slots/hours (still prevents technician double booking). */
  override: z.boolean().optional().default(false),
});
const apptQuery = z.object({
  from: z.iso.datetime({ offset: true }),
  to: z.iso.datetime({ offset: true }),
  technicianId: z.string().uuid().optional(),
});
const apptStatus = z.object({ status: z.enum(['CHECKED_IN', 'COMPLETED', 'NO_SHOW', 'CANCELLED']), note: z.string().trim().max(500).optional().default('') });

const METHOD_LABEL: Record<ServiceMethod, string> = { WORKSHOP: 'Workshop repair', ON_SITE: 'On-site service', PICKUP_DELIVERY: 'Collection & delivery' };

@Injectable()
export class WorkshopRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requests: ServiceRequestsService,
    private readonly booking: BookingService,
    private readonly numbering: NumberingService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  private async load(user: RequestUser, id: string) {
    const sr = await this.prisma.serviceRequest.findFirst({
      where: { id, businessId: user.businessId },
      include: { customer: true, service: true, equipment: { include: { category: true } } },
    });
    if (!sr) throw notFound('Service request');
    return sr;
  }

  async simple(user: RequestUser, id: string, to: 'UNDER_REVIEW' | 'ACCEPTED', note: string) {
    await this.prisma.$transaction((tx) => this.requests.transition(tx, user, id, to, note));
    return this.requests.get(user, id);
  }

  async reject(user: RequestUser, id: string, reason: string) {
    const sr = await this.load(user, id);
    await this.prisma.$transaction(async (tx) => {
      await this.requests.transition(tx, user, id, 'REJECTED', reason, { rejectionReason: reason });
      await this.releaseAppointments(tx, user, id, 'CANCELLED', 'Request rejected');
    });
    await this.notifications.emit({ businessId: user.businessId, event: 'request.rejected', customerId: sr.customerId, link: `/portal/requests/${id}`, vars: { customerName: sr.customer.name, requestNumber: sr.number, reason } });
    return this.requests.get(user, id);
  }

  async cancel(user: RequestUser, id: string, reason: string) {
    const sr = await this.load(user, id);
    if (sr.status === 'CONVERTED') throw conflict('A job card already exists. Cancel the job card instead.');
    await this.prisma.$transaction(async (tx) => {
      await this.requests.transition(tx, user, id, 'CANCELLED', reason);
      await this.releaseAppointments(tx, user, id, 'CANCELLED', 'Request cancelled');
    });
    return this.requests.get(user, id);
  }

  async assign(user: RequestUser, id: string, userId: string | null) {
    await this.load(user, id);
    if (userId) {
      const staff = await this.prisma.user.findFirst({ where: { id: userId, businessId: user.businessId, kind: 'STAFF', status: 'ACTIVE' } });
      if (!staff) throw validationError({ userId: 'Select an active staff member' });
    }
    await this.prisma.serviceRequest.update({ where: { id }, data: { assignedToId: userId } });
    await this.audit.log(user, { action: 'service_request.assign', entityType: 'ServiceRequest', entityId: id, after: { assignedToId: userId } });
    return this.requests.get(user, id);
  }

  private async releaseAppointments(tx: Tx, user: RequestUser, serviceRequestId: string, to: AppointmentStatus, note: string) {
    const open = await tx.appointment.findMany({ where: { serviceRequestId, status: { in: BLOCKING_APPOINTMENT_STATUSES } } });
    for (const a of open) {
      await tx.appointment.update({ where: { id: a.id }, data: { status: to } });
      await this.audit.statusChange(user, user.businessId, 'Appointment', a.id, a.status, to, note, tx);
    }
  }

  /** Propose (customer must accept) or directly confirm (agreed by phone) an appointment. */
  async schedule(user: RequestUser, id: string, body: z.infer<typeof timeSchema>, mode: 'PROPOSED' | 'CONFIRMED') {
    const sr = await this.load(user, id);
    const biz = await this.prisma.business.findUniqueOrThrow({ where: { id: user.businessId } });
    const appt = await this.prisma.$transaction(async (tx) => {
      // Previous open appointments are released first so their time can be reused.
      await this.releaseAppointments(tx, user, id, 'RESCHEDULED', 'Replaced by a new time');
      const r = await this.booking.reserve(tx, user.businessId, {
        serviceId: sr.serviceId, serviceMethod: sr.serviceMethod, island: sr.customer.island, start: new Date(body.startsAt),
        technicianId: body.technicianId, ignoreHours: body.override,
      });
      const a = await tx.appointment.create({
        data: {
          businessId: user.businessId, number: await this.numbering.next(user.businessId, 'AP', tx), serviceRequestId: id, customerId: sr.customerId,
          technicianId: r.technicianId, startsAt: r.startsAt, endsAt: r.endsAt, blockStart: r.blockStart, blockEnd: r.blockEnd,
          serviceMethod: sr.serviceMethod, status: mode, notes: body.notes, createdById: user.id,
        },
      });
      await this.audit.statusChange(user, user.businessId, 'Appointment', a.id, null, mode, body.notes, tx);
      await this.requests.transition(tx, user, id, mode === 'PROPOSED' ? 'APPOINTMENT_PROPOSED' : 'APPOINTMENT_CONFIRMED', `${mode === 'PROPOSED' ? 'Proposed' : 'Confirmed'} ${formatZoned(r.startsAt, biz.timezone)}`);
      return a;
    });
    const vars = {
      customerName: sr.customer.name, requestNumber: sr.number, serviceName: sr.service.name, appointmentNumber: appt.number,
      appointmentTime: formatZoned(appt.startsAt, biz.timezone), serviceMethod: METHOD_LABEL[sr.serviceMethod], equipmentName: equipmentLabel(sr.equipment),
    };
    await this.notifications.emit({ businessId: user.businessId, event: mode === 'PROPOSED' ? 'appointment.proposed' : 'appointment.confirmed', customerId: sr.customerId, vars, link: `/portal/requests/${id}` });
    return this.requests.get(user, id);
  }

  async appointments(user: RequestUser, q: z.infer<typeof apptQuery>) {
    const from = new Date(q.from);
    const to = new Date(q.to);
    if (to.getTime() - from.getTime() > 62 * 86_400_000) throw badRequest('Choose a range of up to 2 months');
    const scopeTech = user.permissions.has('appointments.read') ? q.technicianId : user.technicianId ?? '00000000-0000-0000-0000-000000000000';
    return this.prisma.appointment.findMany({
      where: { businessId: user.businessId, startsAt: { lt: to }, endsAt: { gt: from }, status: { notIn: ['RESCHEDULED', 'DECLINED'] }, ...(scopeTech ? { technicianId: scopeTech } : {}) },
      orderBy: { startsAt: 'asc' },
      include: {
        technician: { select: { id: true, displayName: true, color: true } },
        customer: { select: { id: true, name: true, mobile: true, island: true } },
        serviceRequest: { select: { id: true, number: true, status: true, serviceLocation: true, service: { select: { name: true } }, equipment: { select: { name: true, brand: true, model: true } }, jobCard: { select: { id: true, number: true } } } },
      },
    });
  }

  async reschedule(user: RequestUser, appointmentId: string, body: z.infer<typeof timeSchema>) {
    const a = await this.prisma.appointment.findFirst({
      where: { id: appointmentId, businessId: user.businessId },
      include: { serviceRequest: { include: { customer: true, service: true, equipment: { include: { category: true } } } } },
    });
    if (!a) throw notFound('Appointment');
    if (!['PROPOSED', 'CONFIRMED'].includes(a.status)) throw conflict('Only proposed or confirmed appointments can be moved');
    const sr = a.serviceRequest;
    const biz = await this.prisma.business.findUniqueOrThrow({ where: { id: user.businessId } });
    const updated = await this.prisma.$transaction(async (tx) => {
      const r = await this.booking.reserve(tx, user.businessId, {
        serviceId: sr.serviceId, serviceMethod: a.serviceMethod, island: sr.customer.island, start: new Date(body.startsAt),
        technicianId: body.technicianId ?? a.technicianId ?? undefined, ignoreHours: body.override, ignoreAppointmentId: a.id,
      });
      const u = await tx.appointment.update({
        where: { id: a.id },
        data: { technicianId: r.technicianId, startsAt: r.startsAt, endsAt: r.endsAt, blockStart: r.blockStart, blockEnd: r.blockEnd, notes: body.notes || a.notes },
      });
      await this.audit.log(user, { action: 'appointment.reschedule', entityType: 'Appointment', entityId: a.id, before: { startsAt: a.startsAt, technicianId: a.technicianId }, after: { startsAt: u.startsAt, technicianId: u.technicianId } }, tx);
      await this.audit.statusChange(user, user.businessId, 'Appointment', a.id, a.status, a.status, `Moved to ${formatZoned(u.startsAt, biz.timezone)}`, tx);
      return u;
    });
    if (updated.startsAt.getTime() !== a.startsAt.getTime()) {
      await this.notifications.emit({
        businessId: user.businessId, event: 'appointment.rescheduled', customerId: sr.customerId, link: `/portal/requests/${sr.id}`,
        vars: { customerName: sr.customer.name, requestNumber: sr.number, serviceName: sr.service.name, appointmentTime: formatZoned(updated.startsAt, biz.timezone) },
      });
    }
    return updated;
  }

  async setAppointmentStatus(user: RequestUser, appointmentId: string, status: AppointmentStatus, note: string) {
    const a = await this.prisma.appointment.findFirst({ where: { id: appointmentId, businessId: user.businessId } });
    if (!a) throw notFound('Appointment');
    const allowed: Record<string, AppointmentStatus[]> = {
      PROPOSED: ['CANCELLED'],
      CONFIRMED: ['CHECKED_IN', 'NO_SHOW', 'CANCELLED', 'COMPLETED'],
      CHECKED_IN: ['COMPLETED', 'CANCELLED'],
    };
    if (!allowed[a.status]?.includes(status)) throw conflict(`Cannot change an appointment from ${a.status.toLowerCase()} to ${status.toLowerCase()}`);
    await this.prisma.$transaction(async (tx) => {
      await tx.appointment.update({ where: { id: a.id }, data: { status } });
      await this.audit.statusChange(user, user.businessId, 'Appointment', a.id, a.status, status, note, tx);
    });
    return this.prisma.appointment.findUniqueOrThrow({ where: { id: a.id } });
  }
}

@StaffOnly()
@Controller()
export class WorkshopRequestsController {
  constructor(
    private readonly svc: WorkshopRequestsService,
    private readonly requests: ServiceRequestsService,
    private readonly prisma: PrismaService,
  ) {}

  @RequirePermissions('requests.manage')
  @Post('workshop/service-requests')
  async manual(@CurrentUser() user: RequestUser, @Body(new ZodPipe(manualSchema)) body: z.infer<typeof manualSchema>) {
    const c = await this.prisma.customer.findFirst({ where: { id: body.customerId, businessId: user.businessId } });
    if (!c) throw validationError({ customerId: 'Customer not found' });
    const { customerId, source, priority, ...input } = body;
    return this.requests.create(user, input, { customerId, source, priority, staffOverride: true });
  }

  @RequirePermissions('requests.manage')
  @HttpCode(200)
  @Post('service-requests/:id/review')
  review(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(optionalReason)) b: z.infer<typeof optionalReason>) {
    return this.svc.simple(user, id, 'UNDER_REVIEW', b.note);
  }

  @RequirePermissions('requests.manage')
  @HttpCode(200)
  @Post('service-requests/:id/accept')
  accept(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(optionalReason)) b: z.infer<typeof optionalReason>) {
    return this.svc.simple(user, id, 'ACCEPTED', b.note);
  }

  @RequirePermissions('requests.manage')
  @HttpCode(200)
  @Post('service-requests/:id/reject')
  reject(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(reasonSchema)) b: z.infer<typeof reasonSchema>) {
    return this.svc.reject(user, id, b.reason);
  }

  @RequirePermissions('requests.manage')
  @HttpCode(200)
  @Post('service-requests/:id/staff-cancel')
  cancel(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(reasonSchema)) b: z.infer<typeof reasonSchema>) {
    return this.svc.cancel(user, id, b.reason);
  }

  @RequirePermissions('requests.manage')
  @HttpCode(200)
  @Post('service-requests/:id/assign')
  assign(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(assignSchema)) b: z.infer<typeof assignSchema>) {
    return this.svc.assign(user, id, b.userId);
  }

  @RequirePermissions('requests.manage', 'appointments.manage')
  @HttpCode(200)
  @Post('service-requests/:id/propose')
  propose(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(timeSchema)) b: z.infer<typeof timeSchema>) {
    return this.svc.schedule(user, id, b, 'PROPOSED');
  }

  @RequirePermissions('requests.manage', 'appointments.manage')
  @HttpCode(200)
  @Post('service-requests/:id/confirm')
  confirm(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(timeSchema)) b: z.infer<typeof timeSchema>) {
    return this.svc.schedule(user, id, b, 'CONFIRMED');
  }

  @Get('appointments')
  appointments(@CurrentUser() user: RequestUser, @Query(new ZodPipe(apptQuery)) q: z.infer<typeof apptQuery>) {
    if (!user.permissions.has('appointments.read') && !user.technicianId) throw notFound('Appointments');
    return this.svc.appointments(user, q);
  }

  @RequirePermissions('appointments.manage')
  @HttpCode(200)
  @Post('appointments/:id/reschedule')
  reschedule(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(timeSchema)) b: z.infer<typeof timeSchema>) {
    return this.svc.reschedule(user, id, b);
  }

  @RequirePermissions('appointments.manage')
  @HttpCode(200)
  @Post('appointments/:id/status')
  status(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(apptStatus)) b: z.infer<typeof apptStatus>) {
    return this.svc.setAppointmentStatus(user, id, b.status, b.note);
  }
}
