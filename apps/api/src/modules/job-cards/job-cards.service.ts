import { Injectable } from '@nestjs/common';
import { canTransition, JOB_CARD_TRANSITIONS, type JobCardStatus as JCS } from '@ctf/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { badRequest, conflict, forbidden, notFound, paged, skipTake, validationError } from '../../common/http.js';
import type { RequestUser } from '../../common/request-user.js';
import { AuditService } from '../../core/audit.service.js';
import { NumberingService } from '../../core/numbering.service.js';
import { PrismaService, type Tx } from '../../core/prisma.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { equipmentLabel } from '../service-requests/service-requests.service.js';
import { JobHooks } from './job-hooks.service.js';

export const SECTIONS = {
  general: ['expectedCompletionAt', 'serviceLocation', 'priority'],
  receiving: ['receivingCondition', 'visibleDamage', 'accessoriesReceived', 'customerComplaint', 'customerRemarks', 'meterReadingIn'],
  diagnosis: ['identifiedFaults', 'probableCause', 'recommendedRepair', 'requiredParts', 'estimatedLabourMinutes'],
  execution: ['workPerformed', 'technicianRemarks'],
  testing: ['testingProcedure', 'testResults', 'completionRemarks'],
} as const;
export type Section = keyof typeof SECTIONS;

/** Statuses a technician may move their own job to (from → allowed targets). */
const TECH_TRANSITIONS: Partial<Record<JCS, JCS[]>> = {
  EQUIPMENT_RECEIVED: ['AWAITING_INSPECTION'],
  AWAITING_INSPECTION: ['INSPECTION_IN_PROGRESS'],
  INSPECTION_IN_PROGRESS: ['AWAITING_QUOTATION'],
  AWAITING_CUSTOMER_APPROVAL: ['REPAIR_IN_PROGRESS', 'AWAITING_SPARE_PARTS'],
  AWAITING_SPARE_PARTS: ['REPAIR_IN_PROGRESS'],
  REPAIR_IN_PROGRESS: ['AWAITING_SPARE_PARTS', 'AWAITING_QUOTATION', 'TESTING'],
  TESTING: ['REPAIR_IN_PROGRESS', 'QUALITY_CHECK'],
};

const OPEN_STATUSES: JCS[] = ['EQUIPMENT_RECEIVED', 'AWAITING_INSPECTION', 'INSPECTION_IN_PROGRESS', 'AWAITING_QUOTATION', 'AWAITING_CUSTOMER_APPROVAL', 'AWAITING_SPARE_PARTS', 'REPAIR_IN_PROGRESS', 'TESTING', 'QUALITY_CHECK', 'READY_FOR_COLLECTION'];

export const JOB_LIST_INCLUDE = {
  customer: { select: { id: true, code: true, name: true, mobile: true } },
  equipment: { select: { id: true, code: true, name: true, brand: true, model: true, category: { select: { name: true, icon: true } } } },
  service: { select: { id: true, name: true } },
  assignments: { where: { removedAt: null }, select: { technician: { select: { id: true, displayName: true, color: true } }, isLead: true, acceptedAt: true } },
  serviceRequest: { select: { id: true, number: true } },
} satisfies Prisma.JobCardInclude;

@Injectable()
export class JobCardsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly numbering: NumberingService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly hooks: JobHooks,
  ) {}

  /** Row-level access: staff with jobs.read see all; technicians only their assigned jobs; customers their own. */
  scope(user: RequestUser): Prisma.JobCardWhereInput {
    if (user.kind === 'CUSTOMER') return { businessId: user.businessId, customerId: user.customerId ?? '' };
    if (user.permissions.has('jobs.read')) return { businessId: user.businessId };
    if (user.technicianId) return { businessId: user.businessId, assignments: { some: { technicianId: user.technicianId, removedAt: null } } };
    throw forbidden();
  }

  isAssigned(job: { assignments: { technicianId?: string; technician?: { id: string }; removedAt?: Date | null }[] }, user: RequestUser) {
    return !!user.technicianId && job.assignments.some((a) => (a.technicianId ?? a.technician?.id) === user.technicianId && !a.removedAt);
  }

  async findForUpdate(user: RequestUser, id: string, tx: Tx = this.prisma) {
    const job = await tx.jobCard.findFirst({
      where: { id, ...this.scope(user) },
      include: { assignments: { where: { removedAt: null } }, customer: true, equipment: { include: { category: true } }, service: true },
    });
    if (!job) throw notFound('Job card');
    return job;
  }

  canWork(user: RequestUser, job: Parameters<JobCardsService['isAssigned']>[0]) {
    return user.kind === 'STAFF' && (user.permissions.has('jobs.manage') || (user.permissions.has('jobs.work') && this.isAssigned(job, user)));
  }

  async create(
    user: RequestUser,
    input: { serviceRequestId?: string; customerId?: string; equipmentId?: string; serviceId?: string; receivingCondition?: string; visibleDamage?: string; accessoriesReceived?: string; customerComplaint?: string; customerRemarks?: string; meterReadingIn?: number | null; expectedCompletionAt?: string | null; technicianIds?: string[] },
  ) {
    const businessId = user.businessId;
    let base: { customerId: string; equipmentId: string; serviceId: string; serviceRequestId: string | null; priority: Prisma.JobCardCreateInput['priority']; serviceMethod: Prisma.JobCardCreateInput['serviceMethod']; serviceLocation: string; complaint: string; isWarrantyJob: boolean };
    let technicianFromAppointment: string | null = null;
    if (input.serviceRequestId) {
      const sr = await this.prisma.serviceRequest.findFirst({
        where: { id: input.serviceRequestId, businessId },
        include: { appointments: { where: { status: { in: ['CONFIRMED', 'CHECKED_IN'] } }, orderBy: { startsAt: 'desc' }, take: 1 }, jobCard: true },
      });
      if (!sr) throw notFound('Service request');
      if (sr.jobCard) throw conflict(`Job card ${sr.jobCard.number} already exists for this request`);
      if (['REJECTED', 'CANCELLED'].includes(sr.status)) throw conflict('This request was rejected or cancelled');
      technicianFromAppointment = sr.appointments[0]?.technicianId ?? null;
      base = { customerId: sr.customerId, equipmentId: sr.equipmentId, serviceId: sr.serviceId, serviceRequestId: sr.id, priority: sr.priority, serviceMethod: sr.serviceMethod, serviceLocation: sr.serviceLocation, complaint: sr.problemDescription, isWarrantyJob: sr.warrantyFlag };
    } else {
      if (!input.customerId || !input.equipmentId || !input.serviceId) throw validationError({ serviceRequestId: 'Choose a service request, or a customer, equipment and service' });
      const eq = await this.prisma.equipment.findFirst({ where: { id: input.equipmentId, businessId, customerId: input.customerId } });
      if (!eq) throw validationError({ equipmentId: 'Equipment does not belong to this customer' });
      const svc = await this.prisma.service.findFirst({ where: { id: input.serviceId, businessId } });
      if (!svc) throw validationError({ serviceId: 'Unknown service' });
      base = { customerId: input.customerId, equipmentId: eq.id, serviceId: svc.id, serviceRequestId: null, priority: 'NORMAL', serviceMethod: 'WORKSHOP', serviceLocation: '', complaint: '', isWarrantyJob: false };
    }

    const techIds = [...new Set([...(input.technicianIds ?? []), ...(technicianFromAppointment ? [technicianFromAppointment] : [])])];
    const job = await this.prisma.$transaction(async (tx) => {
      const number = await this.numbering.next(businessId, 'JC', tx);
      const j = await tx.jobCard.create({
        data: {
          businessId, number, customerId: base.customerId, equipmentId: base.equipmentId, serviceId: base.serviceId,
          serviceRequestId: base.serviceRequestId, priority: base.priority, serviceMethod: base.serviceMethod, serviceLocation: base.serviceLocation,
          isWarrantyJob: base.isWarrantyJob, createdById: user.id,
          receivingCondition: input.receivingCondition ?? '', visibleDamage: input.visibleDamage ?? '', accessoriesReceived: input.accessoriesReceived ?? '',
          customerComplaint: input.customerComplaint || base.complaint, customerRemarks: input.customerRemarks ?? '',
          meterReadingIn: input.meterReadingIn ?? null, expectedCompletionAt: input.expectedCompletionAt ? new Date(input.expectedCompletionAt) : null,
        },
      });
      await this.audit.statusChange(user, businessId, 'JobCard', j.id, null, 'EQUIPMENT_RECEIVED', '', tx);
      await this.activity(tx, user, j.id, 'CREATED', `Job card ${number} created`, true);
      if (base.serviceRequestId) {
        const sr = await tx.serviceRequest.findUniqueOrThrow({ where: { id: base.serviceRequestId } });
        await tx.serviceRequest.update({ where: { id: sr.id }, data: { status: 'CONVERTED' } });
        await this.audit.statusChange(user, businessId, 'ServiceRequest', sr.id, sr.status, 'CONVERTED', `Job card ${number}`, tx);
        // Attachments from the request are visible on the job.
        await tx.attachment.updateMany({ where: { serviceRequestId: sr.id, jobCardId: null }, data: { jobCardId: j.id } });
        const appts = await tx.appointment.findMany({ where: { serviceRequestId: sr.id, status: 'CONFIRMED' } });
        for (const a of appts) {
          await tx.appointment.update({ where: { id: a.id }, data: { status: 'CHECKED_IN' } });
          await this.audit.statusChange(user, businessId, 'Appointment', a.id, 'CONFIRMED', 'CHECKED_IN', 'Job card created', tx);
        }
      }
      if (input.meterReadingIn != null) {
        await tx.equipment.update({ where: { id: base.equipmentId }, data: { meterReading: input.meterReadingIn } });
      }
      for (const [i, technicianId] of techIds.entries()) await this.addAssignment(tx, user, j.id, technicianId, i === 0);
      await this.audit.log(user, { action: 'job_card.create', entityType: 'JobCard', entityId: j.id, after: j }, tx);
      return j;
    });
    await this.notifyAll(user, job.id, 'job.equipment_received');
    for (const t of techIds) await this.notifyAssignment(user, job.id, t);
    return this.get(user, job.id);
  }

  private async addAssignment(tx: Tx, user: RequestUser, jobCardId: string, technicianId: string, isLead: boolean) {
    const tech = await tx.technician.findFirst({ where: { id: technicianId, businessId: user.businessId, isActive: true } });
    if (!tech) throw validationError({ technicianId: 'Select an active technician' });
    const existing = await tx.jobAssignment.findFirst({ where: { jobCardId, technicianId, removedAt: null } });
    if (existing) return existing;
    if (isLead) await tx.jobAssignment.updateMany({ where: { jobCardId, removedAt: null }, data: { isLead: false } });
    const a = await tx.jobAssignment.create({ data: { jobCardId, technicianId, isLead, assignedById: user.id } });
    await this.activity(tx, user, jobCardId, 'ASSIGNED', `${tech.displayName} assigned`, true, { technicianId });
    return a;
  }

  async assign(user: RequestUser, id: string, technicianId: string, isLead: boolean) {
    const job = await this.findForUpdate(user, id);
    if (['DELIVERED', 'CLOSED', 'CANCELLED'].includes(job.status)) throw conflict('This job is already finished');
    await this.prisma.$transaction(async (tx) => {
      await this.addAssignment(tx, user, id, technicianId, isLead || job.assignments.length === 0);
      await this.audit.log(user, { action: 'job_card.assign', entityType: 'JobCard', entityId: id, after: { technicianId, isLead } }, tx);
    });
    await this.notifyAssignment(user, id, technicianId);
    return this.get(user, id);
  }

  async unassign(user: RequestUser, id: string, technicianId: string) {
    await this.findForUpdate(user, id);
    const r = await this.prisma.jobAssignment.updateMany({ where: { jobCardId: id, technicianId, removedAt: null }, data: { removedAt: new Date() } });
    if (!r.count) throw notFound('Assignment');
    await this.prisma.$transaction(async (tx) => {
      await this.activity(tx, user, id, 'UNASSIGNED', 'Technician removed from job', false, { technicianId });
      await this.audit.log(user, { action: 'job_card.unassign', entityType: 'JobCard', entityId: id, after: { technicianId } }, tx);
    });
    return this.get(user, id);
  }

  async acceptAssignment(user: RequestUser, id: string) {
    if (!user.technicianId) throw forbidden();
    const r = await this.prisma.jobAssignment.updateMany({ where: { jobCardId: id, technicianId: user.technicianId, removedAt: null, acceptedAt: null }, data: { acceptedAt: new Date() } });
    if (!r.count) throw conflict('Nothing to accept');
    await this.prisma.$transaction((tx) => this.activity(tx, user, id, 'ACCEPTED', `${user.name} accepted the job`, false));
    return this.get(user, id);
  }

  async updateSection(user: RequestUser, id: string, section: Section, data: Record<string, unknown>) {
    const job = await this.findForUpdate(user, id);
    if (user.kind !== 'STAFF') throw forbidden();
    const managerOnly = section === 'general' || section === 'receiving';
    if (managerOnly ? !user.permissions.has('jobs.manage') : !this.canWork(user, job)) throw forbidden();
    if (['CLOSED', 'CANCELLED'].includes(job.status)) throw conflict('Closed job cards cannot be edited');
    const allowed = SECTIONS[section] as readonly string[];
    const patch: Record<string, unknown> = {};
    for (const k of allowed) if (k in data) patch[k] = data[k];
    if ('expectedCompletionAt' in patch) patch.expectedCompletionAt = patch.expectedCompletionAt ? new Date(String(patch.expectedCompletionAt)) : null;
    const before = Object.fromEntries(Object.keys(patch).map((k) => [k, (job as Record<string, unknown>)[k]]));
    await this.prisma.$transaction(async (tx) => {
      await tx.jobCard.update({ where: { id }, data: patch });
      if (section === 'receiving' && typeof patch.meterReadingIn === 'number') await tx.equipment.update({ where: { id: job.equipmentId }, data: { meterReading: patch.meterReadingIn } });
      // Revision trail: every edit keeps the previous values.
      await this.audit.log(user, { action: `job_card.update_${section}`, entityType: 'JobCard', entityId: id, before, after: patch }, tx);
      if (section === 'execution' && typeof patch.workPerformed === 'string' && patch.workPerformed !== job.workPerformed) {
        await this.activity(tx, user, id, 'PROGRESS', 'Work progress updated', false);
      }
    });
    return this.get(user, id);
  }

  async addNote(user: RequestUser, id: string, message: string, isPublic: boolean) {
    const job = await this.findForUpdate(user, id);
    if (!this.canWork(user, job)) throw forbidden();
    await this.prisma.$transaction((tx) => this.activity(tx, user, id, 'NOTE', message, isPublic));
    return this.get(user, id);
  }

  async attach(user: RequestUser, id: string, attachmentIds: string[], context: string) {
    const job = await this.findForUpdate(user, id);
    if (!this.canWork(user, job)) throw forbidden();
    const r = await this.prisma.attachment.updateMany({
      where: { id: { in: attachmentIds }, businessId: user.businessId, uploadedById: user.id, jobCardId: null, equipmentId: null, serviceRequestId: null },
      data: { jobCardId: id, context },
    });
    if (r.count !== attachmentIds.length) throw badRequest('Some files could not be attached');
    await this.prisma.$transaction((tx) => this.activity(tx, user, id, 'PHOTO', `${r.count} photo${r.count === 1 ? '' : 's'} added (${context.toLowerCase()})`, false));
    return this.get(user, id);
  }

  /** Controlled status changes (Part 24) with business rules enforced on the server. */
  async changeStatus(user: RequestUser, id: string, to: JCS, note = '', extra: { handoverTo?: string } = {}) {
    const job = await this.findForUpdate(user, id);
    const from = job.status as JCS;
    if (!canTransition(JOB_CARD_TRANSITIONS, from, to)) throw conflict(`A job cannot move from "${from.replace(/_/g, ' ').toLowerCase()}" to "${to.replace(/_/g, ' ').toLowerCase()}"`);
    const manager = user.permissions.has('jobs.manage');
    if (!manager) {
      const techOk = user.permissions.has('jobs.work') && this.isAssigned(job, user) && (TECH_TRANSITIONS[from] ?? []).includes(to);
      const qcOk = from === 'QUALITY_CHECK' && user.permissions.has('jobs.quality');
      if (!techOk && !qcOk) throw forbidden('You are not allowed to make this status change');
    }
    if (from === 'QUALITY_CHECK' && to === 'READY_FOR_COLLECTION' && !user.permissions.has('jobs.quality')) throw forbidden('Quality approval requires the quality permission');

    // No chargeable work without an approved quotation (Part 11).
    if (to === 'REPAIR_IN_PROGRESS' && (from === 'AWAITING_CUSTOMER_APPROVAL' || from === 'INSPECTION_IN_PROGRESS')) {
      const latest = await this.prisma.quotation.findFirst({ where: { jobCardId: id, status: { notIn: ['SUPERSEDED'] } }, orderBy: { version: 'desc' } });
      const approved = latest?.status === 'APPROVED';
      if (!approved && !(job.isWarrantyJob && manager) && !(from === 'INSPECTION_IN_PROGRESS' && manager && note.trim().length >= 3)) {
        throw conflict('Repair cannot start until the customer has approved the quotation');
      }
    }
    if (to === 'TESTING' && !job.workPerformed.trim()) throw validationError({ workPerformed: 'Record the work performed before testing' });
    if (to === 'QUALITY_CHECK' && !job.testResults.trim()) throw validationError({ testResults: 'Record the test results before submitting for quality check' });
    if (to === 'DELIVERED' && !(extra.handoverTo ?? job.handoverTo).trim()) throw validationError({ handoverTo: 'Enter who the equipment was handed over to' });
    if (to === 'CANCELLED' && note.trim().length < 3) throw validationError({ note: 'Give a reason for cancelling' });

    const now = new Date();
    const data: Prisma.JobCardUpdateInput = { status: to };
    if (to === 'REPAIR_IN_PROGRESS' && !job.workStartedAt) data.workStartedAt = now;
    if (to === 'TESTING') data.workCompletedAt = now;
    if (to === 'READY_FOR_COLLECTION' && from === 'QUALITY_CHECK') {
      data.qualityApprovedById = user.id;
      data.qualityApprovedAt = now;
      data.qualityRemarks = note;
    }
    if (to === 'DELIVERED') {
      data.handoverAt = now;
      if (extra.handoverTo) data.handoverTo = extra.handoverTo;
    }
    if (to === 'CLOSED' || to === 'CANCELLED') data.closedAt = now;

    await this.prisma.$transaction((tx) => this.applyTransition(tx, user, id, from, to, note, data));

    const events: Partial<Record<JCS, string>> = {
      REPAIR_IN_PROGRESS: from === 'AWAITING_SPARE_PARTS' || from === 'TESTING' ? '' : 'job.repair_started',
      AWAITING_SPARE_PARTS: 'job.parts_delay',
      TESTING: 'job.repair_completed',
      QUALITY_CHECK: 'job.quality_pending',
      READY_FOR_COLLECTION: 'job.ready',
    };
    const ev = events[to];
    if (ev) await this.notifyAll(user, id, ev, { note });
    return this.get(user, id);
  }

  /** Writes a status change (optimistic check, history, timeline, hooks). Callers enforce permissions. */
  async applyTransition(tx: Tx, user: RequestUser, id: string, from: JCS, to: JCS, note = '', data: Prisma.JobCardUpdateInput = { status: to }) {
    if (!canTransition(JOB_CARD_TRANSITIONS, from, to)) throw conflict(`A job cannot move from "${from.replace(/_/g, ' ').toLowerCase()}" to "${to.replace(/_/g, ' ').toLowerCase()}"`);
    const r = await tx.jobCard.updateMany({ where: { id, status: from }, data: { ...(data as Prisma.JobCardUpdateManyMutationInput), status: to } });
    if (!r.count) throw conflict('This job was updated by someone else. Please reload.');
    await this.audit.statusChange(user, user.businessId, 'JobCard', id, from, to, note, tx);
    await this.activity(tx, user, id, 'STATUS', `${from.replace(/_/g, ' ').toLowerCase()} → ${to.replace(/_/g, ' ').toLowerCase()}${note ? `: ${note}` : ''}`, true, { from, to });
    await this.hooks.onStatusChanged(tx, user, id, from, to);
  }

  /** System-driven moves along a path (e.g. sending a quotation moves the job to awaiting approval). */
  async advance(tx: Tx, user: RequestUser, id: string, path: JCS[], note = '') {
    const job = await tx.jobCard.findUniqueOrThrow({ where: { id }, select: { status: true } });
    let current = job.status as JCS;
    const start = path.indexOf(current);
    if (start === -1) return current;
    for (const to of path.slice(start + 1)) {
      await this.applyTransition(tx, user, id, current, to, note);
      current = to;
    }
    return current;
  }

  async activity(tx: Tx, user: RequestUser | null, jobCardId: string, type: string, message: string, isPublic: boolean, data?: Record<string, unknown>) {
    const job = await tx.jobCard.findUniqueOrThrow({ where: { id: jobCardId }, select: { businessId: true } });
    await tx.jobActivity.create({ data: { businessId: job.businessId, jobCardId, userId: user?.id ?? null, type, message, isPublic, data: data as never } });
  }

  async notifyAll(user: RequestUser, jobId: string, event: string, extra: Record<string, unknown> = {}) {
    const job = await this.prisma.jobCard.findUniqueOrThrow({ where: { id: jobId }, include: { customer: true, equipment: { include: { category: true } }, service: true } });
    await this.notifications.emit({
      businessId: user.businessId, event, customerId: event === 'job.quality_pending' ? null : job.customerId,
      link: event === 'job.quality_pending' ? `/workshop/jobs/${jobId}` : `/portal/jobs/${jobId}`,
      vars: { customerName: job.customer.name, jobNumber: job.number, equipmentName: equipmentLabel(job.equipment), serviceName: job.service.name, ...extra },
    });
  }

  private async notifyAssignment(user: RequestUser, jobId: string, technicianId: string) {
    const job = await this.prisma.jobCard.findUniqueOrThrow({ where: { id: jobId }, include: { customer: true, equipment: { include: { category: true } }, service: true } });
    const tech = await this.prisma.technician.findUniqueOrThrow({ where: { id: technicianId } });
    const vars = { customerName: job.customer.name, jobNumber: job.number, equipmentName: equipmentLabel(job.equipment), serviceName: job.service.name, technicianName: tech.displayName };
    await this.notifications.emit({ businessId: user.businessId, event: 'job.assigned_to_technician', userId: tech.userId, vars, link: `/technician/jobs/${jobId}` });
    await this.notifications.emit({ businessId: user.businessId, event: 'job.technician_assigned', customerId: job.customerId, vars, link: `/portal/jobs/${jobId}`, dedupeKey: `assign:${jobId}:${technicianId}` });
  }

  async list(user: RequestUser, q: { page: number; pageSize: number; q?: string; status?: string; technicianId?: string; open?: boolean; overdue?: boolean; customerId?: string }) {
    const where: Prisma.JobCardWhereInput = {
      ...this.scope(user),
      ...(q.status ? { status: { in: q.status.split(',') as JCS[] } } : {}),
      ...(q.open ? { status: { in: OPEN_STATUSES } } : {}),
      ...(q.overdue ? { status: { in: OPEN_STATUSES.filter((s) => s !== 'READY_FOR_COLLECTION') }, expectedCompletionAt: { lt: new Date() } } : {}),
      ...(q.technicianId ? { assignments: { some: { technicianId: q.technicianId, removedAt: null } } } : {}),
      ...(q.customerId && user.kind === 'STAFF' ? { customerId: q.customerId } : {}),
      ...(q.q
        ? { OR: [
            { number: { contains: q.q, mode: 'insensitive' } },
            { customer: { name: { contains: q.q, mode: 'insensitive' } } },
            { customer: { mobile: { contains: q.q } } },
            { equipment: { serialNumber: { contains: q.q, mode: 'insensitive' } } },
            { equipment: { code: { contains: q.q, mode: 'insensitive' } } },
          ] }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.jobCard.findMany({ where, include: JOB_LIST_INCLUDE, orderBy: [{ priority: 'desc' }, { receivedAt: 'desc' }], ...skipTake(q.page, q.pageSize) }),
      this.prisma.jobCard.count({ where }),
    ]);
    return paged(items, total, q.page, q.pageSize);
  }

  async get(user: RequestUser, id: string) {
    const isCustomer = user.kind === 'CUSTOMER';
    const job = await this.prisma.jobCard.findFirst({
      where: { id, ...this.scope(user) },
      include: {
        ...JOB_LIST_INCLUDE,
        customer: { select: { id: true, code: true, name: true, mobile: true, email: true, address: true, island: true } },
        equipment: { select: { id: true, code: true, name: true, brand: true, model: true, serialNumber: true, customFields: true, meterReading: true, category: { select: { id: true, name: true, icon: true, fieldDefinitions: true, meterType: true } } } },
        service: { select: { id: true, name: true, warrantyDays: true } },
        assignments: { where: { removedAt: null }, select: { id: true, isLead: true, acceptedAt: true, assignedAt: true, technician: { select: { id: true, displayName: true, color: true, userId: true } } } },
        inspections: {
          orderBy: { startedAt: 'asc' },
          include: { results: { orderBy: [{ section: 'asc' }] , include: { templateItem: { select: { sortOrder: true, required: true } } } }, technician: { select: { displayName: true } }, attachments: { select: { id: true, fileName: true, kind: true } } },
        },
        activities: { where: isCustomer ? { isPublic: true } : {}, orderBy: { createdAt: 'desc' }, take: 100 },
        quotations: {
          where: isCustomer ? { status: { not: 'DRAFT' } } : {},
          orderBy: [{ version: 'desc' }],
          select: { id: true, number: true, version: true, status: true, total: true, currency: true, sentAt: true, respondedAt: true, createdAt: true },
        },
        parts: { orderBy: { createdAt: 'asc' }, include: { inventoryItem: { select: { sku: true } } } },
        attachments: { select: { id: true, fileName: true, kind: true, context: true, createdAt: true } },
        invoices: { where: isCustomer ? { status: 'ISSUED' } : {}, select: { id: true, number: true, status: true, paymentStatus: true, total: true, balance: true, currency: true } },
        warranties: { select: { id: true, type: true, startsOn: true, endsOn: true, coveredComponents: true, status: true } },
      },
    });
    if (!job) throw notFound('Job card');
    const history = await this.prisma.statusHistory.findMany({ where: { entityType: 'JobCard', entityId: id }, orderBy: { createdAt: 'asc' }, select: { fromStatus: true, toStatus: true, note: true, createdAt: true, changedById: true } });
    const serviceHistory = isCustomer ? [] : await this.prisma.jobCard.findMany({
      where: { equipmentId: job.equipment.id, id: { not: id } }, orderBy: { receivedAt: 'desc' }, take: 10,
      select: { id: true, number: true, status: true, receivedAt: true, workPerformed: true, service: { select: { name: true } } },
    });
    const allowedNext = (JOB_CARD_TRANSITIONS[job.status as JCS] ?? []).filter((to) => {
      if (user.kind !== 'STAFF') return false;
      if (user.permissions.has('jobs.manage')) return true;
      if (job.status === 'QUALITY_CHECK' && user.permissions.has('jobs.quality')) return true;
      return user.permissions.has('jobs.work') && this.isAssigned({ assignments: job.assignments }, user) && (TECH_TRANSITIONS[job.status as JCS] ?? []).includes(to);
    });
    if (isCustomer) {
      // Internal notes are not shown to customers.
      const { technicianRemarks: _t, qualityRemarks: _q, ...rest } = job;
      return { ...rest, history, serviceHistory, allowedNext: [] };
    }
    return { ...job, history, serviceHistory, allowedNext, canWork: this.canWork(user, { assignments: job.assignments }) };
  }
}
