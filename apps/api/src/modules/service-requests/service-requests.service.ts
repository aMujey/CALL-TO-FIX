import { Injectable } from '@nestjs/common';
import { canTransition, SERVICE_REQUEST_TRANSITIONS, type ServiceRequestInput, type ServiceRequestStatus as SRS } from '@ctf/shared';
import type { Prisma, Priority, RequestSource } from '../../generated/prisma/client.js';
import { badRequest, conflict, forbidden, notFound, paged, skipTake, validationError } from '../../common/http.js';
import type { RequestUser } from '../../common/request-user.js';
import { dateOnly, formatZoned, zonedDateString } from '../../common/time.js';
import { AuditService } from '../../core/audit.service.js';
import { NumberingService } from '../../core/numbering.service.js';
import { PrismaService, type Tx } from '../../core/prisma.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { BookingService } from '../booking/booking.service.js';

export const REQUEST_INCLUDE = {
  customer: { select: { id: true, code: true, name: true, mobile: true, email: true, island: true } },
  equipment: { select: { id: true, code: true, name: true, brand: true, model: true, category: { select: { id: true, name: true, icon: true } } } },
  service: { select: { id: true, name: true, durationMinutes: true, bookingMethod: true, category: { select: { id: true, name: true } } } },
  appointments: {
    orderBy: { createdAt: 'desc' as const },
    select: { id: true, number: true, startsAt: true, endsAt: true, status: true, serviceMethod: true, technician: { select: { id: true, displayName: true } } },
  },
  jobCard: { select: { id: true, number: true, status: true } },
  attachments: { select: { id: true, fileName: true, mimeType: true, kind: true } },
  warrantyClaims: { select: { id: true, status: true, warranty: { select: { id: true, type: true, endsOn: true, coveredComponents: true } } } },
} satisfies Prisma.ServiceRequestInclude;

export const equipmentLabel = (e: { name?: string | null; brand?: string; model?: string; category?: { name: string } }) =>
  e.name || [e.brand, e.model].filter(Boolean).join(' ') || e.category?.name || 'equipment';

const METHOD_LABEL = { WORKSHOP: 'Workshop repair', ON_SITE: 'On-site service', PICKUP_DELIVERY: 'Collection & delivery' } as const;

export interface CreateRequestOptions {
  customerId: string;
  source: RequestSource;
  priority?: Priority;
  /** Staff may book outside automatic rules (e.g. phone booking with a specific time). */
  staffOverride?: boolean;
}

@Injectable()
export class ServiceRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly numbering: NumberingService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly booking: BookingService,
  ) {}

  async create(user: RequestUser, input: ServiceRequestInput, opts: CreateRequestOptions) {
    const businessId = user.businessId;
    const equipment = await this.prisma.equipment.findFirst({
      where: { id: input.equipmentId, businessId, customerId: opts.customerId, isActive: true },
      include: { category: true },
    });
    if (!equipment) throw validationError({ equipmentId: 'Select one of your registered equipment items' });
    const service = await this.prisma.service.findFirst({
      where: { id: input.serviceId, businessId, isPublished: true },
      include: { category: true },
    });
    if (!service) throw validationError({ serviceId: 'Select a service' });
    if (service.category.equipmentCategoryId && service.category.equipmentCategoryId !== equipment.categoryId) {
      throw validationError({ serviceId: `This service is not available for ${equipment.category.name}` });
    }
    if (!service.serviceMethods.includes(input.serviceMethod)) {
      throw validationError({ serviceMethod: `Available methods: ${service.serviceMethods.map((m) => METHOD_LABEL[m]).join(', ')}` });
    }
    if (input.serviceMethod !== 'WORKSHOP' && !input.serviceLocation) {
      throw validationError({ serviceLocation: 'Enter the address where we should come' });
    }
    const customer = await this.prisma.customer.findUniqueOrThrow({ where: { id: opts.customerId } });
    const biz = await this.prisma.business.findUniqueOrThrow({ where: { id: businessId } });

    const automatic = service.bookingMethod === 'AUTOMATIC' && !service.bookingSuspended;
    if (automatic && !input.slotStart && !opts.staffOverride) throw validationError({ slotStart: 'Please choose an available time slot' });
    const priority: Priority = service.bookingMethod === 'EMERGENCY' ? 'EMERGENCY' : opts.priority ?? 'NORMAL';

    const result = await this.prisma.$transaction(async (tx) => {
      const number = await this.numbering.next(businessId, 'SR', tx);
      const sr = await tx.serviceRequest.create({
        data: {
          businessId, number, customerId: customer.id, equipmentId: equipment.id, serviceId: service.id,
          problemDescription: input.problemDescription,
          preferredDate: input.preferredDate ? dateOnly(input.preferredDate) : null,
          preferredTime: input.preferredTime ?? null,
          serviceMethod: input.serviceMethod,
          serviceLocation: input.serviceLocation || (input.serviceMethod === 'WORKSHOP' ? '' : customer.address),
          comments: input.comments ?? '',
          bookingMethod: service.bookingSuspended && service.bookingMethod === 'AUTOMATIC' ? 'CONFIRMATION_REQUIRED' : service.bookingMethod,
          priority, source: opts.source, createdById: user.id,
        },
      });
      await this.audit.statusChange(user, businessId, 'ServiceRequest', sr.id, null, 'NEW', `Submitted via ${opts.source}`, tx);

      if (input.attachmentIds?.length) {
        const linked = await tx.attachment.updateMany({
          where: { id: { in: input.attachmentIds }, businessId, uploadedById: user.id, serviceRequestId: null, jobCardId: null, equipmentId: null },
          data: { serviceRequestId: sr.id },
        });
        if (linked.count !== input.attachmentIds.length) throw badRequest('One or more uploaded files could not be attached');
      }

      let appointment: { id: string; number: string; startsAt: Date } | null = null;
      if (automatic && input.slotStart) {
        const r = await this.booking.reserve(tx, businessId, {
          serviceId: service.id, serviceMethod: input.serviceMethod, island: customer.island, start: new Date(input.slotStart),
        });
        appointment = await tx.appointment.create({
          data: {
            businessId, number: await this.numbering.next(businessId, 'AP', tx), serviceRequestId: sr.id, customerId: customer.id,
            technicianId: r.technicianId, startsAt: r.startsAt, endsAt: r.endsAt, blockStart: r.blockStart, blockEnd: r.blockEnd,
            serviceMethod: input.serviceMethod, status: 'CONFIRMED', createdById: user.id,
          },
        });
        await tx.serviceRequest.update({ where: { id: sr.id }, data: { status: 'APPOINTMENT_CONFIRMED' } });
        await this.audit.statusChange(user, businessId, 'ServiceRequest', sr.id, 'NEW', 'APPOINTMENT_CONFIRMED', 'Automatic booking', tx);
        await this.audit.statusChange(user, businessId, 'Appointment', appointment.id, null, 'CONFIRMED', 'Automatic booking', tx);
      }

      // Warranty check (Part 15): flag, never auto-approve.
      const today = dateOnly(zonedDateString(new Date(), biz.timezone));
      const warranties = await tx.warranty.findMany({ where: { businessId, equipmentId: equipment.id, status: 'ACTIVE', endsOn: { gte: today } } });
      for (const w of warranties) await tx.warrantyClaim.create({ data: { businessId, warrantyId: w.id, serviceRequestId: sr.id } });
      if (warranties.length) await tx.serviceRequest.update({ where: { id: sr.id }, data: { warrantyFlag: true } });

      await this.audit.log(user, { action: 'service_request.create', entityType: 'ServiceRequest', entityId: sr.id, after: { number, serviceId: service.id, equipmentId: equipment.id, appointment: appointment?.number } }, tx);
      return { sr, appointment, warranties };
    });

    const vars = {
      customerName: customer.name, requestNumber: result.sr.number, equipmentName: equipmentLabel(equipment), serviceName: service.name,
      bookingMethod: result.sr.bookingMethod.replace(/_/g, ' ').toLowerCase(),
      nextStep: result.appointment
        ? `Your appointment is confirmed for ${formatZoned(result.appointment.startsAt, biz.timezone)}.`
        : 'Our team will review it and confirm an appointment with you shortly.',
    };
    const link = `/portal/requests/${result.sr.id}`;
    await this.notifications.emit({ businessId, event: 'request.received', customerId: customer.id, vars, link });
    await this.notifications.emit({ businessId, event: 'request.new_for_staff', vars, link: `/workshop/requests/${result.sr.id}` });
    if (result.appointment) {
      await this.notifications.emit({
        businessId, event: 'appointment.confirmed', customerId: customer.id, link,
        vars: { ...vars, appointmentNumber: result.appointment.number, appointmentTime: formatZoned(result.appointment.startsAt, biz.timezone), serviceMethod: METHOD_LABEL[input.serviceMethod] },
      });
    }
    for (const w of result.warranties) {
      await this.notifications.emit({ businessId, event: 'warranty.claim_flagged', vars: { ...vars, endsOn: w.endsOn.toISOString().slice(0, 10) }, link: `/workshop/requests/${result.sr.id}` });
    }
    return this.get(user, result.sr.id);
  }

  private scope(user: RequestUser): Prisma.ServiceRequestWhereInput {
    if (user.kind === 'CUSTOMER') return { businessId: user.businessId, customerId: user.customerId ?? '00000000-0000-0000-0000-000000000000' };
    if (user.permissions.has('requests.read')) return { businessId: user.businessId };
    throw forbidden();
  }

  async list(user: RequestUser, q: { page: number; pageSize: number; q?: string; status?: string; customerId?: string; equipmentId?: string; active?: boolean }) {
    const where: Prisma.ServiceRequestWhereInput = {
      ...this.scope(user),
      ...(q.status ? { status: { in: q.status.split(',') as SRS[] } } : {}),
      ...(q.active ? { status: { notIn: ['REJECTED', 'CANCELLED', 'CONVERTED'] } } : {}),
      ...(q.customerId && user.kind === 'STAFF' ? { customerId: q.customerId } : {}),
      ...(q.equipmentId ? { equipmentId: q.equipmentId } : {}),
      ...(q.q
        ? { OR: [
            { number: { contains: q.q, mode: 'insensitive' } },
            { customer: { name: { contains: q.q, mode: 'insensitive' } } },
            { customer: { mobile: { contains: q.q } } },
            { problemDescription: { contains: q.q, mode: 'insensitive' } },
          ] }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.serviceRequest.findMany({ where, include: REQUEST_INCLUDE, orderBy: { createdAt: 'desc' }, ...skipTake(q.page, q.pageSize) }),
      this.prisma.serviceRequest.count({ where }),
    ]);
    return paged(items, total, q.page, q.pageSize);
  }

  async get(user: RequestUser, id: string) {
    const sr = await this.prisma.serviceRequest.findFirst({ where: { id, ...this.scope(user) }, include: REQUEST_INCLUDE });
    if (!sr) throw notFound('Service request');
    const history = await this.prisma.statusHistory.findMany({
      where: { entityType: 'ServiceRequest', entityId: id }, orderBy: { createdAt: 'asc' },
      select: { fromStatus: true, toStatus: true, note: true, createdAt: true },
    });
    return { ...sr, history };
  }

  async transition(tx: Tx, user: RequestUser, id: string, to: SRS, note = '', extra: Prisma.ServiceRequestUpdateInput = {}) {
    const sr = await tx.serviceRequest.findFirst({ where: { id, businessId: user.businessId } });
    if (!sr) throw notFound('Service request');
    if (sr.status !== to || to === 'APPOINTMENT_PROPOSED') {
      if (!canTransition(SERVICE_REQUEST_TRANSITIONS, sr.status as SRS, to)) {
        throw conflict(`Cannot change a request from "${sr.status.replace(/_/g, ' ').toLowerCase()}" to "${to.replace(/_/g, ' ').toLowerCase()}"`);
      }
    }
    // Optimistic concurrency: only update if nobody changed the status in between.
    const updated = await tx.serviceRequest.updateMany({ where: { id, status: sr.status }, data: { status: to, ...(extra as object) } });
    if (updated.count === 0) throw conflict('This request was changed by someone else. Please reload.');
    await this.audit.statusChange(user, user.businessId, 'ServiceRequest', id, sr.status, to, note, tx);
    return sr;
  }

  async cancelByCustomer(user: RequestUser, id: string, reason: string) {
    const sr = await this.get(user, id);
    if (sr.jobCard) throw conflict('Work has already started on this request. Please contact the workshop to cancel.');
    await this.prisma.$transaction(async (tx) => {
      await this.transition(tx, user, id, 'CANCELLED', reason || 'Cancelled by customer');
      const appts = await tx.appointment.findMany({ where: { serviceRequestId: id, status: { in: ['PROPOSED', 'CONFIRMED'] } } });
      for (const a of appts) {
        await tx.appointment.update({ where: { id: a.id }, data: { status: 'CANCELLED' } });
        await this.audit.statusChange(user, user.businessId, 'Appointment', a.id, a.status, 'CANCELLED', 'Request cancelled', tx);
      }
      await this.audit.log(user, { action: 'service_request.cancel', entityType: 'ServiceRequest', entityId: id, after: { reason } }, tx);
    });
    return this.get(user, id);
  }

  /** Customer accepts or declines a workshop-proposed appointment (Part 7.2). */
  async respondToProposal(user: RequestUser, appointmentId: string, accept: boolean, comment = '') {
    const appt = await this.prisma.appointment.findFirst({
      where: { id: appointmentId, businessId: user.businessId, customerId: user.customerId ?? '' },
      include: { serviceRequest: { include: { service: true, customer: true } } },
    });
    if (!appt) throw notFound('Appointment');
    if (appt.status !== 'PROPOSED') throw conflict('This appointment is no longer awaiting your response');
    await this.prisma.$transaction(async (tx) => {
      const ok = await tx.appointment.updateMany({
        where: { id: appt.id, status: 'PROPOSED' },
        data: { status: accept ? 'CONFIRMED' : 'DECLINED', customerResponseAt: new Date(), notes: comment ? `${appt.notes}\nCustomer: ${comment}`.trim() : appt.notes },
      });
      if (!ok.count) throw conflict('This appointment is no longer awaiting your response');
      await this.audit.statusChange(user, user.businessId, 'Appointment', appt.id, 'PROPOSED', accept ? 'CONFIRMED' : 'DECLINED', comment, tx);
      await this.transition(tx, user, appt.serviceRequestId, accept ? 'APPOINTMENT_CONFIRMED' : 'UNDER_REVIEW', accept ? 'Customer accepted proposed time' : `Customer declined proposed time. ${comment}`);
    });
    const biz = await this.prisma.business.findUniqueOrThrow({ where: { id: user.businessId } });
    const sr = appt.serviceRequest;
    const vars = {
      customerName: sr.customer.name, requestNumber: sr.number, serviceName: sr.service.name, appointmentNumber: appt.number,
      appointmentTime: formatZoned(appt.startsAt, biz.timezone), serviceMethod: METHOD_LABEL[appt.serviceMethod], response: accept ? 'accepted' : 'declined',
    };
    await this.notifications.emit({ businessId: user.businessId, event: 'appointment.customer_response', vars, link: `/workshop/requests/${sr.id}` });
    if (accept) await this.notifications.emit({ businessId: user.businessId, event: 'appointment.confirmed', customerId: sr.customerId, vars, link: `/portal/requests/${sr.id}` });
    return this.get(user, sr.id);
  }
}
