import { Body, Controller, HttpCode, Injectable, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { z } from 'zod';
import { conflict, CurrentUser, forbidden, notFound, RequireAnyPermission, StaffOnly, validationError, ZodPipe } from '../../common/http.js';
import type { RequestUser } from '../../common/request-user.js';
import { AuditService } from '../../core/audit.service.js';
import { PrismaService } from '../../core/prisma.service.js';
import { JobCardsService } from '../job-cards/job-cards.service.js';
import { num, qtySchema, StockService } from './stock.service.js';

const CLOSED = ['DELIVERED', 'CLOSED', 'CANCELLED'];

const issueSchema = z
  .object({
    inventoryItemId: z.uuid().nullable().optional(),
    /** Required for parts that are not stocked (bought in for this job). */
    description: z.string().trim().max(300).optional().default(''),
    quantity: qtySchema,
    /** Price charged to the customer, in laari. Defaults to the item's selling price. */
    unitPrice: z.number().int().min(0).max(1_000_000_000).optional(),
    chargeable: z.boolean().optional().default(true),
    quotationItemId: z.uuid().nullable().optional(),
  })
  .refine((v) => v.inventoryItemId || v.description.length >= 2, { message: 'Choose a stock item or describe the part', path: ['description'] });
type IssueInput = z.infer<typeof issueSchema>;

/** Parts used on a job. Stocked parts move stock through the ledger (issue and return). */
@Injectable()
export class JobPartsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: JobCardsService,
    private readonly stock: StockService,
    private readonly audit: AuditService,
  ) {}

  private async editableJob(user: RequestUser, jobId: string) {
    const job = await this.jobs.findForUpdate(user, jobId);
    if (!this.jobs.canWork(user, job)) throw forbidden('Only the assigned technician or a manager can record parts');
    if (CLOSED.includes(job.status)) throw conflict('Parts cannot be changed on a delivered, closed or cancelled job');
    const inv = await this.prisma.invoice.findFirst({ where: { jobCardId: jobId, status: 'ISSUED' }, select: { number: true } });
    if (inv) throw conflict(`Invoice ${inv.number} has been issued for this job. Void it before changing parts.`);
    return job;
  }

  async issue(user: RequestUser, jobId: string, input: IssueInput) {
    const job = await this.editableJob(user, jobId);
    const canPrice = user.permissions.has('jobs.manage') || user.permissions.has('invoices.write');
    let description = input.description;
    let unitPrice = input.unitPrice;
    if (unitPrice !== undefined && !canPrice) throw forbidden('Only managers can set the price of a part');
    if (input.quotationItemId) {
      const qi = await this.prisma.quotationItem.findFirst({ where: { id: input.quotationItemId, quotation: { jobCardId: jobId, status: 'APPROVED' } } });
      if (!qi) throw validationError({ quotationItemId: 'That line is not on an approved quotation for this job' });
      unitPrice ??= qi.unitPrice;
      description ||= qi.description;
    }
    if (input.inventoryItemId) {
      const item = await this.prisma.inventoryItem.findFirst({ where: { id: input.inventoryItemId, businessId: user.businessId, isActive: true } });
      if (!item) throw validationError({ inventoryItemId: 'Item not found in inventory' });
      unitPrice ??= item.sellingPrice;
      description ||= item.description;
    }
    const part = await this.prisma.$transaction(async (tx) => {
      const move = input.inventoryItemId
        ? await this.stock.move(tx, user, { inventoryItemId: input.inventoryItemId, type: 'ISSUE_TO_JOB', quantity: -input.quantity, jobCardId: jobId, reference: job.number })
        : null;
      const p = await tx.jobPart.create({
        data: {
          businessId: user.businessId, jobCardId: jobId, inventoryItemId: input.inventoryItemId ?? null, description, quantity: input.quantity,
          unitPrice: unitPrice ?? 0, chargeable: input.chargeable, quotationItemId: input.quotationItemId ?? null, stockTransactionId: move?.id ?? null, recordedById: user.id,
        },
      });
      await this.jobs.activity(tx, user, jobId, 'PART', `Part used: ${input.quantity} × ${description}`, false, { partId: p.id });
      await this.audit.log(user, { action: 'job.part_issue', entityType: 'JobPart', entityId: p.id, after: { jobNumber: job.number, description, quantity: input.quantity, unitPrice, chargeable: input.chargeable } }, tx);
      return p;
    });
    return { ...part, quantity: num(part.quantity) };
  }

  async returnPart(user: RequestUser, partId: string, reason: string) {
    const part = await this.prisma.jobPart.findFirst({ where: { id: partId, businessId: user.businessId } });
    if (!part) throw notFound('Part');
    if (part.returnedAt) throw conflict('This part has already been returned');
    const job = await this.editableJob(user, part.jobCardId);
    await this.prisma.$transaction(async (tx) => {
      const r = await tx.jobPart.updateMany({ where: { id: partId, returnedAt: null }, data: { returnedAt: new Date() } });
      if (!r.count) throw conflict('This part has already been returned');
      if (part.inventoryItemId && part.stockTransactionId) {
        await this.stock.move(tx, user, { inventoryItemId: part.inventoryItemId, type: 'RETURN_FROM_JOB', quantity: num(part.quantity), jobCardId: part.jobCardId, reference: job.number, reason });
      }
      await this.jobs.activity(tx, user, part.jobCardId, 'PART', `Part returned: ${num(part.quantity)} × ${part.description}${reason ? ` (${reason})` : ''}`, false, { partId });
      await this.audit.log(user, { action: 'job.part_return', entityType: 'JobPart', entityId: partId, after: { reason } }, tx);
    });
    return { ok: true };
  }
}

@StaffOnly()
@Controller()
export class JobPartsController {
  constructor(private readonly parts: JobPartsService) {}

  @RequireAnyPermission('jobs.manage', 'jobs.work')
  @Post('jobs/:id/parts')
  issue(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(issueSchema)) body: IssueInput) {
    return this.parts.issue(user, id, body);
  }

  @RequireAnyPermission('jobs.manage', 'jobs.work')
  @HttpCode(200)
  @Post('job-parts/:id/return')
  returnPart(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(z.object({ reason: z.string().trim().max(300).optional().default('') }))) body: { reason: string }) {
    return this.parts.returnPart(user, id, body.reason);
  }
}
