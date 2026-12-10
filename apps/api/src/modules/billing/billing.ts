import { Body, Controller, Get, HttpCode, Injectable, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { calculateTotals, formatMoney, invoiceBalance } from '@ctf/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { conflict, CurrentUser, CustomerOnly, forbidden, notFound, paged, RequireAnyPermission, RequirePermissions, skipTake, StaffOnly, validationError, ZodPipe } from '../../common/http.js';
import type { RequestUser } from '../../common/request-user.js';
import { addDays, dateOnly, zonedDateString, zonedToUtc } from '../../common/time.js';
import { AuditService } from '../../core/audit.service.js';
import { BusinessService } from '../../core/business.service.js';
import { NumberingService } from '../../core/numbering.service.js';
import { PrismaService, type Tx } from '../../core/prisma.service.js';
import { qtySchema, num } from '../inventory/stock.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { equipmentLabel } from '../service-requests/service-requests.service.js';

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const money = z.number().int().min(0).max(1_000_000_000);
const lineSchema = z.object({
  kind: z.enum(['LABOUR', 'PART', 'CONSUMABLE', 'TRANSPORT', 'OTHER']),
  inventoryItemId: z.uuid().nullable().optional(),
  description: z.string().trim().min(1, 'Describe the line').max(300),
  quantity: qtySchema,
  unitPrice: money,
  discount: money.optional().default(0),
  taxable: z.boolean().optional().default(true),
});
const invoiceSchema = z.object({
  discount: money.optional().default(0),
  notes: z.string().trim().max(4000).optional().default(''),
  dueAt: dateStr.nullable().optional(),
  items: z.array(lineSchema).max(300).default([]),
});
type InvoiceInput = z.infer<typeof invoiceSchema>;
const manualInvoiceSchema = invoiceSchema.extend({ customerId: z.uuid('Choose a customer'), equipmentId: z.uuid().nullable().optional() });
const paymentSchema = z.object({
  amount: z.number().int().positive('Enter an amount').max(1_000_000_000),
  method: z.string().trim().min(1, 'Choose a payment method').max(30),
  reference: z.string().trim().max(100).optional().default(''),
  notes: z.string().trim().max(1000).optional().default(''),
  receivedAt: z.iso.datetime({ offset: true }).optional(),
});
type PaymentInput = z.infer<typeof paymentSchema>;
const refundSchema = z.object({
  amount: z.number().int().positive('Enter an amount').max(1_000_000_000),
  method: z.string().trim().min(1, 'Choose how the refund was paid').max(30),
  reference: z.string().trim().max(100).optional().default(''),
  reason: z.string().trim().min(3, 'Give a reason').max(1000),
  paymentId: z.uuid().nullable().optional(),
});
type RefundInput = z.infer<typeof refundSchema>;
const reasonSchema = z.object({ reason: z.string().trim().min(3, 'Give a reason').max(1000) });
const listSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  status: z.string().max(100).optional(),
  paymentStatus: z.string().max(100).optional(),
  q: z.string().trim().max(100).optional(),
  customerId: z.uuid().optional(),
  jobCardId: z.uuid().optional(),
  overdue: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
});
const paymentListSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  from: dateStr.optional(),
  to: dateStr.optional(),
  method: z.string().max(30).optional(),
  q: z.string().trim().max(100).optional(),
});

const INVOICE_INCLUDE = {
  items: { orderBy: { sortOrder: 'asc' } },
  customer: { select: { id: true, code: true, name: true, mobile: true, email: true, address: true, island: true, companyName: true } },
  equipment: { select: { id: true, code: true, name: true, brand: true, model: true, serialNumber: true, category: { select: { name: true } } } },
  jobCard: { select: { id: true, number: true, status: true } },
  quotation: { select: { id: true, number: true, version: true } },
  payments: { orderBy: { receivedAt: 'asc' } },
  refunds: { orderBy: { refundedAt: 'asc' } },
} satisfies Prisma.InvoiceInclude;

@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly numbering: NumberingService,
    private readonly audit: AuditService,
    private readonly business: BusinessService,
    private readonly notifications: NotificationsService,
  ) {}

  /** All money is calculated on the server (Part 26). */
  private async totals(businessId: string, input: Pick<InvoiceInput, 'items' | 'discount'>) {
    const b = await this.business.get(businessId);
    const taxRateBps = b.taxEnabled ? b.taxRateBps : 0;
    const t = calculateTotals({ lines: input.items, discount: input.discount, taxRateBps, pricesIncludeTax: b.pricesIncludeTax });
    return {
      header: {
        subtotal: t.subtotal, labourTotal: t.labourTotal, partsTotal: t.partsTotal, otherTotal: t.otherTotal, discount: input.discount,
        discountTotal: t.discountTotal, taxName: b.taxName, taxRateBps, pricesIncludeTax: b.pricesIncludeTax, taxTotal: t.taxTotal, total: t.total,
      },
      lines: input.items.map((it, i) => ({
        kind: it.kind, inventoryItemId: it.inventoryItemId ?? null, description: it.description, quantity: it.quantity, unitPrice: it.unitPrice,
        discount: Math.min(it.discount, t.lines[i]!.gross), taxable: it.taxable, lineTotal: t.lines[i]!.net, sortOrder: i,
      })),
      currency: b.currency,
    };
  }

  private scope(user: RequestUser): Prisma.InvoiceWhereInput {
    if (user.kind === 'CUSTOMER') return { businessId: user.businessId, customerId: user.customerId ?? '', status: 'ISSUED' };
    if (user.permissions.has('invoices.read') || user.permissions.has('payments.record')) return { businessId: user.businessId };
    throw forbidden();
  }

  /** Row lock so concurrent payments, refunds and voids are applied one at a time. */
  private async lock(tx: Tx, businessId: string, id: string) {
    const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Invoice" WHERE id = ${id}::uuid AND "businessId" = ${businessId}::uuid FOR UPDATE`;
    if (!rows.length) throw notFound('Invoice');
    return tx.invoice.findUniqueOrThrow({ where: { id } });
  }

  /** Recompute amountPaid / refunds / balance / payment status from the payment records. */
  private async recompute(tx: Tx, id: string) {
    const inv = await tx.invoice.findUniqueOrThrow({ where: { id } });
    const [payments, refunds] = await Promise.all([
      tx.payment.findMany({ where: { invoiceId: id, status: 'VALID' }, select: { amount: true } }),
      tx.refund.findMany({ where: { invoiceId: id }, select: { amount: true } }),
    ]);
    const b = invoiceBalance({ total: inv.total, payments: payments.map((p) => p.amount), refunds: refunds.map((r) => r.amount), cancelled: inv.status === 'VOID' });
    return tx.invoice.update({ where: { id }, data: { amountPaid: b.paid, amountRefunded: b.refunded, balance: inv.status === 'VOID' ? 0 : b.balance, paymentStatus: b.status } });
  }

  private async checkInventory(businessId: string, items: InvoiceInput['items']) {
    const ids = [...new Set(items.map((i) => i.inventoryItemId).filter(Boolean))] as string[];
    if (!ids.length) return;
    const n = await this.prisma.inventoryItem.count({ where: { businessId, id: { in: ids } } });
    if (n !== ids.length) throw validationError({ items: 'A part does not exist in inventory' });
  }

  /** Draft invoice built from the approved quotation and the parts recorded on the job. */
  async createFromJob(user: RequestUser, jobId: string) {
    const job = await this.prisma.jobCard.findFirst({ where: { id: jobId, businessId: user.businessId }, include: { service: true } });
    if (!job) throw notFound('Job card');
    if (job.status === 'CANCELLED') throw conflict('This job was cancelled');
    const existing = await this.prisma.invoice.findFirst({ where: { jobCardId: jobId, status: { not: 'VOID' } } });
    if (existing) throw conflict(`Invoice ${existing.number ?? '(draft)'} already exists for this job`);
    const quote = await this.prisma.quotation.findFirst({ where: { jobCardId: jobId, status: 'APPROVED' }, orderBy: { version: 'desc' }, include: { items: { orderBy: { sortOrder: 'asc' } } } });
    const parts = await this.prisma.jobPart.findMany({ where: { jobCardId: jobId, returnedAt: null, chargeable: true, quotationItemId: null }, orderBy: { createdAt: 'asc' } });

    const items: InvoiceInput['items'] = [];
    for (const qi of quote?.items ?? []) {
      items.push({ kind: qi.kind, inventoryItemId: qi.inventoryItemId, description: qi.description, quantity: num(qi.quantity), unitPrice: qi.unitPrice, discount: qi.discount, taxable: qi.taxable });
    }
    // Parts used that were not on the quotation (e.g. warranty or additional consumables marked chargeable).
    for (const p of parts) {
      items.push({ kind: 'PART', inventoryItemId: p.inventoryItemId, description: p.description, quantity: num(p.quantity), unitPrice: p.unitPrice, discount: 0, taxable: true });
    }
    if (!quote && job.service.priceType === 'FIXED' && job.service.price && !job.isWarrantyJob) {
      items.unshift({ kind: 'LABOUR', inventoryItemId: null, description: job.service.name, quantity: 1, unitPrice: job.service.price, discount: 0, taxable: true });
    }
    const t = await this.totals(user.businessId, { items, discount: quote?.discount ?? 0 });
    const inv = await this.prisma.$transaction(async (tx) => {
      const created = await tx.invoice.create({
        data: {
          businessId: user.businessId, jobCardId: jobId, quotationId: quote?.id ?? null, customerId: job.customerId, equipmentId: job.equipmentId,
          currency: t.currency, ...t.header, balance: t.header.total, notes: job.isWarrantyJob ? 'Warranty job' : '', createdById: user.id, items: { create: t.lines },
        },
      });
      await this.audit.statusChange(user, user.businessId, 'Invoice', created.id, null, 'DRAFT', '', tx);
      await this.audit.log(user, { action: 'invoice.create', entityType: 'Invoice', entityId: created.id, after: { jobNumber: job.number, total: created.total } }, tx);
      return created;
    });
    return this.get(user, inv.id);
  }

  async createManual(user: RequestUser, input: z.infer<typeof manualInvoiceSchema>) {
    const customer = await this.prisma.customer.findFirst({ where: { id: input.customerId, businessId: user.businessId } });
    if (!customer) throw validationError({ customerId: 'Customer not found' });
    if (input.equipmentId) {
      const eq = await this.prisma.equipment.findFirst({ where: { id: input.equipmentId, customerId: customer.id } });
      if (!eq) throw validationError({ equipmentId: 'Equipment not found for this customer' });
    }
    await this.checkInventory(user.businessId, input.items);
    const t = await this.totals(user.businessId, input);
    const inv = await this.prisma.$transaction(async (tx) => {
      const created = await tx.invoice.create({
        data: {
          businessId: user.businessId, customerId: customer.id, equipmentId: input.equipmentId ?? null, currency: t.currency, ...t.header, balance: t.header.total,
          notes: input.notes, dueAt: input.dueAt ? dateOnly(input.dueAt) : null, createdById: user.id, items: { create: t.lines },
        },
      });
      await this.audit.statusChange(user, user.businessId, 'Invoice', created.id, null, 'DRAFT', '', tx);
      await this.audit.log(user, { action: 'invoice.create', entityType: 'Invoice', entityId: created.id, after: { total: created.total } }, tx);
      return created;
    });
    return this.get(user, inv.id);
  }

  async update(user: RequestUser, id: string, input: InvoiceInput) {
    const before = await this.prisma.invoice.findFirst({ where: { id, businessId: user.businessId }, include: { items: true } });
    if (!before) throw notFound('Invoice');
    if (before.status !== 'DRAFT') throw conflict('Only draft invoices can be edited');
    await this.checkInventory(user.businessId, input.items);
    const t = await this.totals(user.businessId, input);
    if (t.header.total < before.amountPaid - before.amountRefunded) throw validationError({ items: 'The total cannot be less than the advance already paid' });
    await this.prisma.$transaction(async (tx) => {
      await this.lock(tx, user.businessId, id);
      await tx.invoiceItem.deleteMany({ where: { invoiceId: id } });
      await tx.invoice.update({ where: { id }, data: { ...t.header, notes: input.notes, dueAt: input.dueAt ? dateOnly(input.dueAt) : null, items: { create: t.lines } } });
      await this.recompute(tx, id);
      await this.audit.log(user, { action: 'invoice.update', entityType: 'Invoice', entityId: id, before: { total: before.total, items: before.items.length }, after: { total: t.header.total, items: t.lines.length } }, tx);
    });
    return this.get(user, id);
  }

  async issue(user: RequestUser, id: string) {
    const b = await this.business.get(user.businessId);
    const dueDays = await this.business.setting<number>(user.businessId, 'invoice.dueDays', 7);
    await this.prisma.$transaction(async (tx) => {
      const inv = await this.lock(tx, user.businessId, id);
      if (inv.status !== 'DRAFT') throw conflict('This invoice has already been issued');
      const count = await tx.invoiceItem.count({ where: { invoiceId: id } });
      if (!count) throw validationError({ items: 'Add at least one line before issuing' });
      const now = new Date();
      const number = await this.numbering.next(user.businessId, 'INV', tx, now);
      const due = inv.dueAt ?? dateOnly(addDays(zonedDateString(now, b.timezone), dueDays));
      await tx.invoice.update({ where: { id }, data: { status: 'ISSUED', number, issuedAt: now, dueAt: due } });
      await this.recompute(tx, id);
      await this.audit.statusChange(user, user.businessId, 'Invoice', id, 'DRAFT', 'ISSUED', '', tx);
      await this.audit.log(user, { action: 'invoice.issue', entityType: 'Invoice', entityId: id, after: { number, total: inv.total } }, tx);
      if (inv.jobCardId) {
        await tx.jobActivity.create({ data: { businessId: user.businessId, jobCardId: inv.jobCardId, userId: user.id, type: 'INVOICE', message: `Invoice ${number} issued`, isPublic: true } });
      }
    });
    const inv = await this.prisma.invoice.findUniqueOrThrow({ where: { id }, include: { customer: true } });
    await this.notifications.emit({
      businessId: user.businessId, event: 'invoice.issued', customerId: inv.customerId, link: `/portal/invoices/${id}`, dedupeKey: `invoice.issued:${id}`,
      vars: { customerName: inv.customer.name, invoiceNumber: inv.number, total: formatMoney(inv.total, inv.currency), balance: formatMoney(inv.balance, inv.currency) },
    });
    return this.get(user, id);
  }

  async void(user: RequestUser, id: string, reason: string) {
    await this.prisma.$transaction(async (tx) => {
      const inv = await this.lock(tx, user.businessId, id);
      if (inv.status === 'VOID') throw conflict('This invoice is already void');
      if (inv.amountPaid - inv.amountRefunded > 0) throw conflict('Refund or reverse the payments on this invoice before voiding it');
      await tx.invoice.update({ where: { id }, data: { status: 'VOID', voidedAt: new Date(), voidedById: user.id, voidReason: reason } });
      await this.recompute(tx, id);
      await this.audit.statusChange(user, user.businessId, 'Invoice', id, inv.status, 'VOID', reason, tx);
      await this.audit.log(user, { action: 'invoice.void', entityType: 'Invoice', entityId: id, before: { status: inv.status, total: inv.total }, after: { reason } }, tx);
    });
    return this.get(user, id);
  }

  async recordPayment(user: RequestUser, id: string, input: PaymentInput) {
    const method = await this.prisma.paymentMethod.findFirst({ where: { businessId: user.businessId, code: input.method, isActive: true } });
    if (!method) throw validationError({ method: 'Choose a valid payment method' });
    const receivedAt = input.receivedAt ? new Date(input.receivedAt) : new Date();
    if (receivedAt.getTime() > Date.now() + 5 * 60_000) throw validationError({ receivedAt: 'The payment date cannot be in the future' });
    const payment = await this.prisma.$transaction(async (tx) => {
      const inv = await this.lock(tx, user.businessId, id);
      if (inv.status === 'VOID') throw conflict('This invoice is void');
      if (inv.total <= 0) throw conflict('This invoice has nothing to pay');
      if (input.amount > inv.balance) throw validationError({ amount: `The balance is ${formatMoney(inv.balance, inv.currency)}. Payments cannot exceed it.` });
      const receiptNumber = await this.numbering.next(user.businessId, 'RCPT', tx, receivedAt);
      const p = await tx.payment.create({
        data: {
          businessId: user.businessId, receiptNumber, invoiceId: id, amount: input.amount, currency: inv.currency, method: method.code,
          reference: input.reference, notes: input.notes, isAdvance: inv.status === 'DRAFT', receivedAt, receivedById: user.id,
        },
      });
      await this.recompute(tx, id);
      await this.audit.log(user, { action: 'payment.record', entityType: 'Payment', entityId: p.id, after: { receiptNumber, invoiceId: id, amount: p.amount, method: p.method } }, tx);
      return p;
    });
    const inv = await this.prisma.invoice.findUniqueOrThrow({ where: { id }, include: { customer: true } });
    await this.notifications.emit({
      businessId: user.businessId, event: 'payment.received', customerId: inv.customerId, link: inv.status === 'ISSUED' ? `/portal/invoices/${id}` : '/portal',
      dedupeKey: `payment:${payment.id}`,
      vars: { customerName: inv.customer.name, invoiceNumber: inv.number ?? 'advance', receiptNumber: payment.receiptNumber, amount: formatMoney(payment.amount, inv.currency), balance: formatMoney(inv.balance, inv.currency) },
    });
    return this.getPayment(user, payment.id);
  }

  /** Payments are never deleted: a mistaken payment is reversed with a reason. */
  async reversePayment(user: RequestUser, paymentId: string, reason: string) {
    const p = await this.prisma.payment.findFirst({ where: { id: paymentId, businessId: user.businessId } });
    if (!p) throw notFound('Payment');
    await this.prisma.$transaction(async (tx) => {
      await this.lock(tx, user.businessId, p.invoiceId);
      const refunded = await tx.refund.aggregate({ where: { paymentId }, _sum: { amount: true } });
      if ((refunded._sum.amount ?? 0) > 0) throw conflict('A refund has been recorded against this payment, so it cannot be reversed');
      const r = await tx.payment.updateMany({ where: { id: paymentId, status: 'VALID' }, data: { status: 'REVERSED', reversedAt: new Date(), reversedById: user.id, reversalReason: reason } });
      if (!r.count) throw conflict('This payment has already been reversed');
      await this.recompute(tx, p.invoiceId);
      await this.audit.statusChange(user, user.businessId, 'Payment', paymentId, 'VALID', 'REVERSED', reason, tx);
      await this.audit.log(user, { action: 'payment.reverse', entityType: 'Payment', entityId: paymentId, before: { amount: p.amount, receiptNumber: p.receiptNumber }, after: { reason } }, tx);
    });
    return this.get(user, p.invoiceId);
  }

  async refund(user: RequestUser, id: string, input: RefundInput) {
    await this.prisma.$transaction(async (tx) => {
      const inv = await this.lock(tx, user.businessId, id);
      const netPaid = inv.amountPaid - inv.amountRefunded;
      if (input.amount > netPaid) throw validationError({ amount: `Only ${formatMoney(netPaid, inv.currency)} has been paid and not refunded` });
      if (input.paymentId) {
        const p = await tx.payment.findFirst({ where: { id: input.paymentId, invoiceId: id, status: 'VALID' } });
        if (!p) throw validationError({ paymentId: 'Choose a valid payment on this invoice' });
        const already = await tx.refund.aggregate({ where: { paymentId: p.id }, _sum: { amount: true } });
        if (input.amount > p.amount - (already._sum.amount ?? 0)) throw validationError({ amount: `At most ${formatMoney(p.amount - (already._sum.amount ?? 0), inv.currency)} can be refunded from receipt ${p.receiptNumber}` });
      }
      const r = await tx.refund.create({
        data: { businessId: user.businessId, invoiceId: id, paymentId: input.paymentId ?? null, amount: input.amount, method: input.method, reference: input.reference, reason: input.reason, createdById: user.id },
      });
      await this.recompute(tx, id);
      await this.audit.log(user, { action: 'refund.record', entityType: 'Refund', entityId: r.id, after: { invoiceId: id, amount: r.amount, reason: r.reason } }, tx);
    });
    return this.get(user, id);
  }

  async list(user: RequestUser, q: z.infer<typeof listSchema>) {
    const b = await this.business.get(user.businessId);
    const where: Prisma.InvoiceWhereInput = {
      ...this.scope(user),
      ...(q.status && user.kind === 'STAFF' ? { status: { in: q.status.split(',') as never } } : {}),
      ...(q.paymentStatus ? { paymentStatus: { in: q.paymentStatus.split(',') as never } } : {}),
      ...(q.customerId && user.kind === 'STAFF' ? { customerId: q.customerId } : {}),
      ...(q.jobCardId ? { jobCardId: q.jobCardId } : {}),
      ...(q.overdue ? { status: 'ISSUED', balance: { gt: 0 }, dueAt: { lt: dateOnly(zonedDateString(new Date(), b.timezone)) } } : {}),
      ...(q.q
        ? { OR: [
            { number: { contains: q.q, mode: 'insensitive' } },
            { customer: { name: { contains: q.q, mode: 'insensitive' } } },
            { customer: { mobile: { contains: q.q } } },
            { jobCard: { number: { contains: q.q, mode: 'insensitive' } } },
          ] }
        : {}),
    };
    const [items, total, sums] = await Promise.all([
      this.prisma.invoice.findMany({
        where, orderBy: [{ createdAt: 'desc' }], ...skipTake(q.page, q.pageSize),
        select: {
          id: true, number: true, status: true, paymentStatus: true, currency: true, total: true, amountPaid: true, amountRefunded: true, balance: true,
          issuedAt: true, dueAt: true, createdAt: true, customer: { select: { id: true, name: true, mobile: true } }, jobCard: { select: { id: true, number: true } },
        },
      }),
      this.prisma.invoice.count({ where }),
      this.prisma.invoice.aggregate({ where: { ...where, status: 'ISSUED' }, _sum: { total: true, balance: true } }),
    ]);
    return { ...paged(items, total, q.page, q.pageSize), sums: { total: sums._sum.total ?? 0, balance: sums._sum.balance ?? 0 } };
  }

  async get(user: RequestUser, id: string) {
    const inv = await this.prisma.invoice.findFirst({ where: { id, ...this.scope(user) }, include: INVOICE_INCLUDE });
    if (!inv) throw notFound('Invoice');
    const b = await this.business.get(user.businessId);
    const history = user.kind === 'STAFF'
      ? await this.prisma.statusHistory.findMany({ where: { entityType: 'Invoice', entityId: id }, orderBy: { createdAt: 'asc' }, select: { fromStatus: true, toStatus: true, note: true, createdAt: true } })
      : [];
    const payments = user.kind === 'CUSTOMER' ? inv.payments.filter((p) => p.status === 'VALID').map(({ reversalReason: _r, notes: _n, ...p }) => p) : inv.payments;
    return {
      ...inv, payments, items: inv.items.map((i) => ({ ...i, quantity: num(i.quantity) })), history,
      business: { name: b.name, legalName: b.legalName, address: b.address, phone: b.phone, email: b.email, taxRegistrationNo: b.taxRegistrationNo, logoUrl: b.logoUrl },
    };
  }

  async listPayments(user: RequestUser, q: z.infer<typeof paymentListSchema>) {
    const b = await this.business.get(user.businessId);
    const where: Prisma.PaymentWhereInput = {
      businessId: user.businessId,
      ...(q.method ? { method: q.method } : {}),
      ...(q.from || q.to
        ? { receivedAt: { ...(q.from ? { gte: zonedToUtc(q.from, '00:00', b.timezone) } : {}), ...(q.to ? { lt: zonedToUtc(addDays(q.to, 1), '00:00', b.timezone) } : {}) } }
        : {}),
      ...(q.q ? { OR: [{ receiptNumber: { contains: q.q, mode: 'insensitive' } }, { reference: { contains: q.q, mode: 'insensitive' } }, { invoice: { number: { contains: q.q, mode: 'insensitive' } } }, { invoice: { customer: { name: { contains: q.q, mode: 'insensitive' } } } }] } : {}),
    };
    const [items, total, sum] = await Promise.all([
      this.prisma.payment.findMany({
        where, orderBy: { receivedAt: 'desc' }, ...skipTake(q.page, q.pageSize),
        include: { invoice: { select: { id: true, number: true, customer: { select: { id: true, name: true } } } } },
      }),
      this.prisma.payment.count({ where }),
      this.prisma.payment.aggregate({ where: { ...where, status: 'VALID' }, _sum: { amount: true } }),
    ]);
    return { ...paged(items, total, q.page, q.pageSize), validTotal: sum._sum.amount ?? 0 };
  }

  async getPayment(user: RequestUser, id: string) {
    const p = await this.prisma.payment.findFirst({
      where: { id, businessId: user.businessId, ...(user.kind === 'CUSTOMER' ? { status: 'VALID', invoice: { customerId: user.customerId ?? '' } } : {}) },
      include: { invoice: { select: { id: true, number: true, status: true, total: true, balance: true, currency: true, customer: { select: { id: true, name: true, mobile: true, code: true } } } } },
    });
    if (!p) throw notFound('Payment');
    const b = await this.business.get(user.businessId);
    const method = await this.prisma.paymentMethod.findFirst({ where: { businessId: user.businessId, code: p.method }, select: { name: true } });
    const receiver = await this.prisma.user.findUnique({ where: { id: p.receivedById }, select: { name: true } });
    return { ...p, methodName: method?.name ?? p.method, receivedBy: receiver?.name ?? '', business: { name: b.name, address: b.address, phone: b.phone, taxRegistrationNo: b.taxRegistrationNo } };
  }

  paymentMethods(user: RequestUser) {
    return this.prisma.paymentMethod.findMany({ where: { businessId: user.businessId, isActive: true }, orderBy: { sortOrder: 'asc' }, select: { code: true, name: true } });
  }
}

@StaffOnly()
@Controller()
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  @RequireAnyPermission('invoices.read', 'payments.record')
  @Get('invoices')
  list(@CurrentUser() user: RequestUser, @Query(new ZodPipe(listSchema)) q: z.infer<typeof listSchema>) {
    return this.billing.list(user, q);
  }

  @RequirePermissions('invoices.write')
  @Post('invoices')
  createManual(@CurrentUser() user: RequestUser, @Body(new ZodPipe(manualInvoiceSchema)) body: z.infer<typeof manualInvoiceSchema>) {
    return this.billing.createManual(user, body);
  }

  @RequirePermissions('invoices.write')
  @Post('jobs/:id/invoice')
  createFromJob(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.billing.createFromJob(user, id);
  }

  @RequireAnyPermission('invoices.read', 'payments.record')
  @Get('invoices/:id')
  get(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.billing.get(user, id);
  }

  @RequirePermissions('invoices.write')
  @Put('invoices/:id')
  update(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(invoiceSchema)) body: InvoiceInput) {
    return this.billing.update(user, id, body);
  }

  @RequirePermissions('invoices.write')
  @HttpCode(200)
  @Post('invoices/:id/issue')
  issue(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.billing.issue(user, id);
  }

  @RequirePermissions('invoices.void')
  @HttpCode(200)
  @Post('invoices/:id/void')
  void(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(reasonSchema)) body: { reason: string }) {
    return this.billing.void(user, id, body.reason);
  }

  @RequirePermissions('payments.record')
  @Post('invoices/:id/payments')
  pay(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(paymentSchema)) body: PaymentInput) {
    return this.billing.recordPayment(user, id, body);
  }

  @RequirePermissions('payments.correct')
  @Post('invoices/:id/refunds')
  refund(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(refundSchema)) body: RefundInput) {
    return this.billing.refund(user, id, body);
  }

  @RequireAnyPermission('payments.record', 'invoices.read')
  @Get('payments')
  payments(@CurrentUser() user: RequestUser, @Query(new ZodPipe(paymentListSchema)) q: z.infer<typeof paymentListSchema>) {
    return this.billing.listPayments(user, q);
  }

  @RequireAnyPermission('payments.record', 'invoices.read')
  @Get('payments/:id')
  payment(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.billing.getPayment(user, id);
  }

  @RequirePermissions('payments.correct')
  @HttpCode(200)
  @Post('payments/:id/reverse')
  reverse(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(reasonSchema)) body: { reason: string }) {
    return this.billing.reversePayment(user, id, body.reason);
  }

  @Get('payment-methods')
  methods(@CurrentUser() user: RequestUser) {
    return this.billing.paymentMethods(user);
  }
}

@CustomerOnly()
@Controller('portal')
export class PortalBillingController {
  constructor(private readonly billing: BillingService) {}

  @Get('invoices')
  list(@CurrentUser() user: RequestUser, @Query(new ZodPipe(listSchema)) q: z.infer<typeof listSchema>) {
    return this.billing.list(user, q);
  }

  @Get('invoices/:id')
  get(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.billing.get(user, id);
  }

  @Get('payments/:id')
  payment(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.billing.getPayment(user, id);
  }
}
