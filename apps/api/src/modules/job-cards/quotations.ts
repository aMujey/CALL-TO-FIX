import { Body, Controller, Get, HttpCode, Injectable, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { calculateTotals, canTransition, formatMoney, QUOTATION_TRANSITIONS, type QuotationStatus } from '@ctf/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { conflict, CurrentUser, CustomerOnly, forbidden, notFound, paged, RequirePermissions, skipTake, StaffOnly, validationError, ZodPipe } from '../../common/http.js';
import type { RequestUser } from '../../common/request-user.js';
import { addDays, dateOnly, zonedDateString } from '../../common/time.js';
import { AuditService } from '../../core/audit.service.js';
import { BusinessService } from '../../core/business.service.js';
import { NumberingService } from '../../core/numbering.service.js';
import { PrismaService, type Tx } from '../../core/prisma.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { equipmentLabel } from '../service-requests/service-requests.service.js';
import { JobCardsService } from './job-cards.service.js';

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const itemSchema = z.object({
  kind: z.enum(['LABOUR', 'PART', 'CONSUMABLE', 'TRANSPORT', 'OTHER']),
  inventoryItemId: z.string().uuid().nullable().optional(),
  description: z.string().trim().min(1, 'Describe the line').max(300),
  quantity: z.number().positive('Quantity must be more than 0').max(100000).refine((q) => Math.round(q * 1000) === q * 1000 || Math.abs(Math.round(q * 1000) - q * 1000) < 1e-6, 'At most 3 decimals'),
  /** Minor units (laari). */
  unitPrice: z.number().int().min(0).max(1_000_000_000),
  discount: z.number().int().min(0).optional().default(0),
  taxable: z.boolean().optional().default(true),
});
const quotationSchema = z.object({
  findings: z.string().trim().max(8000).optional().default(''),
  recommendedRepairs: z.string().trim().max(8000).optional().default(''),
  notes: z.string().trim().max(4000).optional().default(''),
  currency: z.string().length(3).optional(),
  discount: z.number().int().min(0).optional().default(0),
  validUntil: dateStr.nullable().optional(),
  estimatedCompletionDate: dateStr.nullable().optional(),
  items: z.array(itemSchema).max(200).default([]),
});
type QuotationInput = z.infer<typeof quotationSchema>;
const respondSchema = z.object({
  response: z.enum(['APPROVE', 'REJECT', 'CLARIFY']),
  remarks: z.string().trim().max(2000).optional().default(''),
});
type RespondInput = z.infer<typeof respondSchema>;
const listSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  status: z.string().max(200).optional(),
  q: z.string().trim().max(100).optional(),
  jobCardId: z.string().uuid().optional(),
});

const QUOTE_INCLUDE = {
  items: { orderBy: { sortOrder: 'asc' } },
  customer: { select: { id: true, code: true, name: true, mobile: true, email: true, address: true, island: true } },
  equipment: { select: { id: true, code: true, name: true, brand: true, model: true, serialNumber: true, category: { select: { name: true } } } },
  jobCard: { select: { id: true, number: true, status: true } },
} satisfies Prisma.QuotationInclude;

const OPEN: QuotationStatus[] = ['DRAFT', 'SENT', 'CLARIFICATION_REQUESTED'];
const RESPONSE_STATUS = { APPROVE: 'APPROVED', REJECT: 'REJECTED', CLARIFY: 'CLARIFICATION_REQUESTED' } as const;

@Injectable()
export class QuotationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly numbering: NumberingService,
    private readonly audit: AuditService,
    private readonly business: BusinessService,
    private readonly notifications: NotificationsService,
    private readonly jobs: JobCardsService,
  ) {}

  /** All totals are calculated here on the server (Part 26). */
  private async totals(businessId: string, input: Pick<QuotationInput, 'items' | 'discount'>) {
    const b = await this.business.get(businessId);
    const taxRateBps = b.taxEnabled ? b.taxRateBps : 0;
    const t = calculateTotals({ lines: input.items, discount: input.discount, taxRateBps, pricesIncludeTax: b.pricesIncludeTax });
    return {
      header: {
        subtotal: t.subtotal, labourTotal: t.labourTotal, partsTotal: t.partsTotal, otherTotal: t.otherTotal,
        discount: input.discount, discountTotal: t.discountTotal, taxName: b.taxName, taxRateBps, pricesIncludeTax: b.pricesIncludeTax,
        taxTotal: t.taxTotal, total: t.total,
      },
      lines: input.items.map((it, i) => ({
        kind: it.kind, inventoryItemId: it.inventoryItemId ?? null, description: it.description, quantity: it.quantity,
        unitPrice: it.unitPrice, discount: Math.min(it.discount, t.lines[i]!.gross), taxable: it.taxable, lineTotal: t.lines[i]!.net, sortOrder: i,
      })),
      currency: b.currency,
    };
  }

  private async checkInventory(businessId: string, items: QuotationInput['items']) {
    const ids = [...new Set(items.map((i) => i.inventoryItemId).filter(Boolean))] as string[];
    if (!ids.length) return;
    const n = await this.prisma.inventoryItem.count({ where: { businessId, id: { in: ids } } });
    if (n !== ids.length) throw validationError({ items: 'A part does not exist in inventory' });
  }

  private scope(user: RequestUser): Prisma.QuotationWhereInput {
    if (user.kind === 'CUSTOMER') return { businessId: user.businessId, customerId: user.customerId ?? '', status: { not: 'DRAFT' } };
    if (user.permissions.has('quotations.read')) return { businessId: user.businessId };
    if (user.technicianId) return { businessId: user.businessId, jobCard: { assignments: { some: { technicianId: user.technicianId, removedAt: null } } } };
    throw forbidden();
  }

  async create(user: RequestUser, jobId: string, input: QuotationInput) {
    const job = await this.jobs.findForUpdate(user, jobId);
    if (!['INSPECTION_IN_PROGRESS', 'AWAITING_QUOTATION', 'REPAIR_IN_PROGRESS', 'AWAITING_CUSTOMER_APPROVAL'].includes(job.status)) {
      throw conflict('A quotation can be prepared after inspection, or for additional work during repair');
    }
    const open = await this.prisma.quotation.findFirst({ where: { jobCardId: jobId, status: { in: OPEN } } });
    if (open) throw conflict(`Quotation ${open.number} is still open. Edit or revise it instead.`);
    await this.checkInventory(user.businessId, input.items);
    const t = await this.totals(user.businessId, input);
    // Prefill findings from the latest completed inspection when left blank.
    const insp = input.findings ? null : await this.prisma.inspection.findFirst({ where: { jobCardId: jobId, completedAt: { not: null } }, orderBy: { completedAt: 'desc' } });
    const q = await this.prisma.$transaction(async (tx) => {
      const number = await this.numbering.next(user.businessId, 'QT', tx);
      const created = await tx.quotation.create({
        data: {
          businessId: user.businessId, number, version: 1, jobCardId: jobId, customerId: job.customerId, equipmentId: job.equipmentId,
          findings: input.findings || insp?.summary || job.identifiedFaults || '', recommendedRepairs: input.recommendedRepairs || job.recommendedRepair || '',
          notes: input.notes, currency: input.currency ?? t.currency, ...t.header,
          validUntil: input.validUntil ? dateOnly(input.validUntil) : null,
          estimatedCompletionDate: input.estimatedCompletionDate ? dateOnly(input.estimatedCompletionDate) : null,
          createdById: user.id, items: { create: t.lines },
        },
      });
      await this.audit.statusChange(user, user.businessId, 'Quotation', created.id, null, 'DRAFT', '', tx);
      await this.audit.log(user, { action: 'quotation.create', entityType: 'Quotation', entityId: created.id, after: { number, total: created.total } }, tx);
      return created;
    });
    return this.get(user, q.id);
  }

  async update(user: RequestUser, id: string, input: QuotationInput) {
    const q = await this.prisma.quotation.findFirst({ where: { id, businessId: user.businessId }, include: { items: true } });
    if (!q) throw notFound('Quotation');
    if (q.status !== 'DRAFT') throw conflict('Only draft quotations can be edited. Create a revision instead.');
    await this.checkInventory(user.businessId, input.items);
    const t = await this.totals(user.businessId, input);
    await this.prisma.$transaction(async (tx) => {
      await tx.quotationItem.deleteMany({ where: { quotationId: id } });
      await tx.quotation.update({
        where: { id },
        data: {
          findings: input.findings, recommendedRepairs: input.recommendedRepairs, notes: input.notes, currency: input.currency ?? q.currency, ...t.header,
          validUntil: input.validUntil ? dateOnly(input.validUntil) : null,
          estimatedCompletionDate: input.estimatedCompletionDate ? dateOnly(input.estimatedCompletionDate) : null,
          items: { create: t.lines },
        },
      });
      await this.audit.log(user, { action: 'quotation.update', entityType: 'Quotation', entityId: id, before: { total: q.total, items: q.items }, after: { total: t.header.total, items: t.lines } }, tx);
    });
    return this.get(user, id);
  }

  private async transition(tx: Tx, user: RequestUser, id: string, from: QuotationStatus, to: QuotationStatus, note: string, data: Prisma.QuotationUpdateManyMutationInput = {}) {
    if (!canTransition(QUOTATION_TRANSITIONS, from, to)) throw conflict(`A ${from.toLowerCase()} quotation cannot become ${to.toLowerCase()}`);
    const r = await tx.quotation.updateMany({ where: { id, status: from }, data: { ...data, status: to } });
    if (!r.count) throw conflict('This quotation was updated by someone else. Please reload.');
    await this.audit.statusChange(user, user.businessId, 'Quotation', id, from, to, note, tx);
  }

  async send(user: RequestUser, id: string) {
    const q = await this.prisma.quotation.findFirst({ where: { id, businessId: user.businessId }, include: { items: true, jobCard: true } });
    if (!q) throw notFound('Quotation');
    if (!q.items.length) throw validationError({ items: 'Add at least one line before sending' });
    if (!['DRAFT', 'CLARIFICATION_REQUESTED'].includes(q.status)) throw conflict('This quotation has already been sent');
    const b = await this.business.get(user.businessId);
    const today = zonedDateString(new Date(), b.timezone);
    const validityDays = await this.business.setting<number>(user.businessId, 'quotation.validityDays', 14);
    const validUntil = q.validUntil && q.validUntil >= dateOnly(today) ? q.validUntil : dateOnly(addDays(today, validityDays));
    await this.prisma.$transaction(async (tx) => {
      await this.transition(tx, user, id, q.status as QuotationStatus, 'SENT', '', { sentAt: new Date(), validUntil });
      await this.jobs.advance(tx, user, q.jobCardId, ['INSPECTION_IN_PROGRESS', 'AWAITING_QUOTATION', 'AWAITING_CUSTOMER_APPROVAL'], `Quotation ${q.number} sent`);
      if (q.jobCard.status === 'REPAIR_IN_PROGRESS') {
        await this.jobs.applyTransition(tx, user, q.jobCardId, 'REPAIR_IN_PROGRESS', 'AWAITING_QUOTATION', 'Additional work found');
        await this.jobs.applyTransition(tx, user, q.jobCardId, 'AWAITING_QUOTATION', 'AWAITING_CUSTOMER_APPROVAL', `Quotation ${q.number} sent`);
      }
      await this.jobs.activity(tx, user, q.jobCardId, 'QUOTATION', `Quotation ${q.number} v${q.version} sent for approval`, true);
    });
    await this.notify(id, 'quotation.issued');
    return this.get(user, id);
  }

  /** Creates the next version. The previous version is kept unchanged and marked superseded. */
  async revise(user: RequestUser, id: string) {
    const q = await this.prisma.quotation.findFirst({ where: { id, businessId: user.businessId }, include: { items: true, jobCard: true, nextVersion: true } });
    if (!q) throw notFound('Quotation');
    if (q.nextVersion) throw conflict('A newer version already exists');
    if (!['SENT', 'CLARIFICATION_REQUESTED', 'REJECTED', 'EXPIRED'].includes(q.status)) throw conflict('Only sent, rejected or expired quotations can be revised');
    const next = await this.prisma.$transaction(async (tx) => {
      await this.transition(tx, user, id, q.status as QuotationStatus, 'SUPERSEDED', `Revised to v${q.version + 1}`);
      const { id: _id, items, jobCard, nextVersion: _n, createdAt: _c, updatedAt: _u, sentAt: _s, respondedAt: _r, respondedById: _rb, customerRemarks, status: _st, ...rest } = q;
      const n = await tx.quotation.create({
        data: {
          ...rest, version: q.version + 1, previousVersionId: q.id, status: 'DRAFT', createdById: user.id,
          notes: q.notes, validUntil: null,
          items: { create: items.map(({ id: _i, quotationId: _q, ...it }) => it) },
        },
      });
      await this.audit.statusChange(user, user.businessId, 'Quotation', n.id, null, 'DRAFT', `Revision of v${q.version}${customerRemarks ? `; customer remarks: ${customerRemarks}` : ''}`, tx);
      if (jobCard.status === 'AWAITING_CUSTOMER_APPROVAL') await this.jobs.applyTransition(tx, user, q.jobCardId, 'AWAITING_CUSTOMER_APPROVAL', 'AWAITING_QUOTATION', `Quotation ${q.number} being revised`);
      return n;
    });
    return this.get(user, next.id);
  }

  /** Customer approval, rejection or clarification. Staff may record a response received by phone/in person. */
  async respond(user: RequestUser, id: string, input: RespondInput) {
    const q = await this.prisma.quotation.findFirst({ where: { id, ...this.scope(user) } });
    if (!q) throw notFound('Quotation');
    if (q.status !== 'SENT') throw conflict(q.status === 'APPROVED' ? 'This quotation is already approved' : 'This quotation is not awaiting a response');
    if (input.response === 'CLARIFY' && input.remarks.length < 3) {
      throw validationError({ remarks: 'Tell us what you would like clarified' });
    }
    const b = await this.business.get(user.businessId);
    if (q.validUntil && q.validUntil < dateOnly(zonedDateString(new Date(), b.timezone))) {
      await this.prisma.$transaction((tx) => this.transition(tx, user, id, 'SENT', 'EXPIRED', 'Validity period ended'));
      throw conflict('This quotation has expired. Please ask us for an updated quotation.');
    }
    const to = RESPONSE_STATUS[input.response];
    const note = user.kind === 'STAFF' ? `Recorded by staff${input.remarks ? `: ${input.remarks}` : ''}` : input.remarks;
    await this.prisma.$transaction(async (tx) => {
      await this.transition(tx, user, id, 'SENT', to, note, { respondedAt: new Date(), respondedById: user.id, customerRemarks: input.remarks });
      const verb = { APPROVE: 'approved', REJECT: 'rejected', CLARIFY: 'asked for clarification on' }[input.response];
      await this.jobs.activity(tx, user, q.jobCardId, 'QUOTATION', `Customer ${verb} quotation ${q.number} v${q.version}${input.remarks ? `: ${input.remarks}` : ''}`, true);
      await this.audit.log(user, { action: `quotation.${input.response.toLowerCase()}`, entityType: 'Quotation', entityId: id, after: { status: to, remarks: input.remarks } }, tx);
    });
    const response = { APPROVE: 'approved', REJECT: 'rejected', CLARIFY: 'requested clarification on' }[input.response];
    await this.notify(id, 'quotation.responded', { response, remarks: input.remarks });
    if (input.response === 'APPROVE') await this.notify(id, 'quotation.approved');
    return this.get(user, id);
  }

  private async notify(id: string, event: string, extra: Record<string, unknown> = {}) {
    const q = await this.prisma.quotation.findUniqueOrThrow({ where: { id }, include: { customer: true, equipment: { include: { category: true } } } });
    const staff = event === 'quotation.responded';
    await this.notifications.emit({
      businessId: q.businessId, event, customerId: staff ? null : q.customerId,
      link: staff ? `/workshop/jobs/${q.jobCardId}` : `/portal/quotations/${q.id}`,
      dedupeKey: `${event}:${q.id}:${q.status}`,
      vars: { customerName: q.customer.name, quotationNumber: q.number, version: q.version, equipmentName: equipmentLabel(q.equipment), total: formatMoney(q.total, q.currency), ...extra },
    });
  }

  async get(user: RequestUser, id: string) {
    const q = await this.prisma.quotation.findFirst({ where: { id, ...this.scope(user) }, include: QUOTE_INCLUDE });
    if (!q) throw notFound('Quotation');
    const versions = await this.prisma.quotation.findMany({
      where: { businessId: q.businessId, number: q.number, ...(user.kind === 'CUSTOMER' ? { status: { not: 'DRAFT' } } : {}) },
      orderBy: { version: 'desc' }, select: { id: true, version: true, status: true, total: true, createdAt: true, sentAt: true },
    });
    const history = await this.prisma.statusHistory.findMany({ where: { entityType: 'Quotation', entityId: id }, orderBy: { createdAt: 'asc' }, select: { fromStatus: true, toStatus: true, note: true, createdAt: true } });
    return { ...q, items: q.items.map((i) => ({ ...i, quantity: Number(i.quantity) })), versions, history };
  }

  async list(user: RequestUser, q: z.infer<typeof listSchema>) {
    const where: Prisma.QuotationWhereInput = {
      ...this.scope(user),
      ...(q.status ? { status: { in: q.status.split(',') as QuotationStatus[] } } : {}),
      ...(q.jobCardId ? { jobCardId: q.jobCardId } : {}),
      ...(q.q ? { OR: [{ number: { contains: q.q, mode: 'insensitive' } }, { customer: { name: { contains: q.q, mode: 'insensitive' } } }] } : {}),
    };
    if (user.kind === 'CUSTOMER') where.AND = [{ status: { not: 'DRAFT' } }];
    const [items, total] = await Promise.all([
      this.prisma.quotation.findMany({ where, include: { customer: { select: { name: true } }, equipment: { select: { name: true, brand: true, model: true } }, jobCard: { select: { id: true, number: true } } }, orderBy: { createdAt: 'desc' }, ...skipTake(q.page, q.pageSize) }),
      this.prisma.quotation.count({ where }),
    ]);
    return paged(items, total, q.page, q.pageSize);
  }
}

@StaffOnly()
@Controller()
export class QuotationsController {
  constructor(private readonly quotations: QuotationsService) {}

  @RequirePermissions('quotations.read')
  @Get('quotations')
  list(@CurrentUser() user: RequestUser, @Query(new ZodPipe(listSchema)) q: z.infer<typeof listSchema>) {
    return this.quotations.list(user, q);
  }

  @RequirePermissions('quotations.write')
  @Post('jobs/:id/quotations')
  create(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(quotationSchema)) body: QuotationInput) {
    return this.quotations.create(user, id, body);
  }

  @Get('quotations/:id')
  get(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.quotations.get(user, id);
  }

  @RequirePermissions('quotations.write')
  @Put('quotations/:id')
  update(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(quotationSchema)) body: QuotationInput) {
    return this.quotations.update(user, id, body);
  }

  @RequirePermissions('quotations.write')
  @HttpCode(200)
  @Post('quotations/:id/send')
  send(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.quotations.send(user, id);
  }

  @RequirePermissions('quotations.write')
  @HttpCode(200)
  @Post('quotations/:id/revise')
  revise(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.quotations.revise(user, id);
  }

  @RequirePermissions('quotations.write')
  @HttpCode(200)
  @Post('quotations/:id/record-response')
  record(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(respondSchema)) body: RespondInput) {
    return this.quotations.respond(user, id, body);
  }
}

@CustomerOnly()
@Controller('portal/quotations')
export class PortalQuotationsController {
  constructor(private readonly quotations: QuotationsService) {}

  @Get()
  list(@CurrentUser() user: RequestUser, @Query(new ZodPipe(listSchema)) q: z.infer<typeof listSchema>) {
    return this.quotations.list(user, q);
  }

  @Get(':id')
  get(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.quotations.get(user, id);
  }

  @HttpCode(200)
  @Post(':id/respond')
  respond(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(respondSchema)) body: RespondInput) {
    return this.quotations.respond(user, id, body);
  }
}
