import { Body, Controller, Get, HttpCode, Injectable, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { badRequest, conflict, CurrentUser, forbidden, notFound, RequireAnyPermission, RequirePermissions, StaffOnly, validationError, ZodPipe } from '../../common/http.js';
import type { RequestUser } from '../../common/request-user.js';
import { AuditService } from '../../core/audit.service.js';
import { PrismaService } from '../../core/prisma.service.js';
import { JobCardsService } from './job-cards.service.js';

const RESPONSE_TYPES = ['PASS_FAIL', 'NORMAL_ABNORMAL', 'NUMBER', 'TEXT', 'PHOTO'] as const;

const templateSchema = z.object({
  equipmentCategoryId: z.string().uuid(),
  name: z.string().trim().min(2).max(120),
  isActive: z.boolean().optional().default(true),
  items: z.array(z.object({
    id: z.string().uuid().optional(),
    section: z.string().trim().min(1).max(80).default('General'),
    label: z.string().trim().min(1).max(200),
    responseType: z.enum(RESPONSE_TYPES),
    unit: z.string().trim().max(20).optional().nullable(),
    required: z.boolean().optional().default(false),
  })).min(1, 'Add at least one checklist item').max(200),
});
type TemplateInput = z.infer<typeof templateSchema>;

const resultsSchema = z.object({
  summary: z.string().trim().max(4000).optional(),
  remarks: z.string().trim().max(4000).optional(),
  results: z.array(z.object({
    id: z.string().uuid(),
    value: z.string().trim().max(2000).nullable().optional(),
    numericValue: z.number().finite().nullable().optional(),
    comment: z.string().trim().max(2000).optional(),
  })).max(300).default([]),
  attachmentIds: z.array(z.string().uuid()).max(20).optional(),
});
type ResultsInput = z.infer<typeof resultsSchema>;

const ALLOWED_VALUES: Record<string, string[]> = { PASS_FAIL: ['PASS', 'FAIL', 'NA'], NORMAL_ABNORMAL: ['NORMAL', 'ABNORMAL', 'NA'] };

@Injectable()
export class InspectionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly jobs: JobCardsService,
  ) {}

  // ── Templates (Part 10: configurable per equipment category) ──

  listTemplates(user: RequestUser, equipmentCategoryId?: string) {
    return this.prisma.inspectionTemplate.findMany({
      where: { businessId: user.businessId, ...(equipmentCategoryId ? { equipmentCategoryId } : {}) },
      include: { items: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } }, equipmentCategory: { select: { id: true, name: true } } },
      orderBy: [{ equipmentCategory: { name: 'asc' } }, { name: 'asc' }],
    });
  }

  async saveTemplate(user: RequestUser, id: string | null, input: TemplateInput) {
    const cat = await this.prisma.equipmentCategory.findFirst({ where: { id: input.equipmentCategoryId, businessId: user.businessId } });
    if (!cat) throw validationError({ equipmentCategoryId: 'Unknown equipment category' });
    return this.prisma.$transaction(async (tx) => {
      let before: unknown = null;
      let templateId = id;
      if (id) {
        const t = await tx.inspectionTemplate.findFirst({ where: { id, businessId: user.businessId }, include: { items: true } });
        if (!t) throw notFound('Inspection template');
        before = t;
        await tx.inspectionTemplate.update({ where: { id }, data: { name: input.name, isActive: input.isActive, equipmentCategoryId: cat.id } });
        // Items already used in inspections are retired, not deleted, so past results keep their meaning.
        const keep = new Set(input.items.map((i) => i.id).filter(Boolean));
        await tx.inspectionTemplateItem.updateMany({ where: { templateId: id, id: { notIn: [...keep] as string[] } }, data: { isActive: false } });
      } else {
        const t = await tx.inspectionTemplate.create({ data: { businessId: user.businessId, equipmentCategoryId: cat.id, name: input.name, isActive: input.isActive } });
        templateId = t.id;
      }
      for (const [sortOrder, it] of input.items.entries()) {
        const data = { section: it.section, label: it.label, responseType: it.responseType, unit: it.unit ?? null, required: it.required, sortOrder, isActive: true };
        if (it.id) {
          const r = await tx.inspectionTemplateItem.updateMany({ where: { id: it.id, templateId: templateId! }, data });
          if (!r.count) throw validationError({ items: 'A checklist item does not belong to this template' });
        } else {
          await tx.inspectionTemplateItem.create({ data: { ...data, templateId: templateId! } });
        }
      }
      const after = await tx.inspectionTemplate.findUniqueOrThrow({ where: { id: templateId! }, include: { items: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } } } });
      await this.audit.log(user, { action: id ? 'inspection_template.update' : 'inspection_template.create', entityType: 'InspectionTemplate', entityId: templateId!, before, after }, tx);
      return after;
    });
  }

  // ── Inspections on a job ──

  async start(user: RequestUser, jobId: string, templateId?: string) {
    const job = await this.jobs.findForUpdate(user, jobId);
    if (!this.jobs.canWork(user, job)) throw forbidden();
    if (!['EQUIPMENT_RECEIVED', 'AWAITING_INSPECTION', 'INSPECTION_IN_PROGRESS', 'REPAIR_IN_PROGRESS'].includes(job.status)) {
      throw conflict('An inspection cannot be started at this stage of the job');
    }
    const open = await this.prisma.inspection.findFirst({ where: { jobCardId: jobId, completedAt: null } });
    if (open) return this.get(user, open.id);
    const template = templateId
      ? await this.prisma.inspectionTemplate.findFirst({ where: { id: templateId, businessId: user.businessId, isActive: true }, include: { items: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } } } })
      : await this.prisma.inspectionTemplate.findFirst({ where: { businessId: user.businessId, equipmentCategoryId: job.equipment.categoryId, isActive: true }, include: { items: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } } }, orderBy: { createdAt: 'asc' } });
    if (templateId && !template) throw validationError({ templateId: 'Unknown inspection template' });

    const inspection = await this.prisma.$transaction(async (tx) => {
      const i = await tx.inspection.create({
        data: {
          businessId: user.businessId, jobCardId: jobId, templateId: template?.id ?? null, technicianId: user.technicianId ?? null,
          results: { create: (template?.items ?? []).map((it) => ({ templateItemId: it.id, section: it.section, label: it.label, responseType: it.responseType, unit: it.unit })) },
        },
      });
      await this.jobs.advance(tx, user, jobId, ['EQUIPMENT_RECEIVED', 'AWAITING_INSPECTION', 'INSPECTION_IN_PROGRESS']);
      await this.jobs.activity(tx, user, jobId, 'INSPECTION', 'Inspection started', true);
      await this.audit.log(user, { action: 'inspection.start', entityType: 'Inspection', entityId: i.id, after: { jobId, templateId: template?.id } }, tx);
      return i;
    });
    return this.get(user, inspection.id);
  }

  async get(user: RequestUser, id: string) {
    const i = await this.prisma.inspection.findFirst({
      where: { id, businessId: user.businessId },
      include: {
        results: { include: { templateItem: { select: { sortOrder: true, required: true } } } },
        attachments: { select: { id: true, fileName: true, kind: true } },
        technician: { select: { displayName: true } },
        jobCard: { select: { id: true, number: true, status: true } },
      },
    });
    if (!i) throw notFound('Inspection');
    await this.jobs.findForUpdate(user, i.jobCardId); // enforces job visibility
    i.results.sort((a, b) => (a.templateItem?.sortOrder ?? 999) - (b.templateItem?.sortOrder ?? 999));
    return i;
  }

  private async editable(user: RequestUser, id: string) {
    const i = await this.prisma.inspection.findFirst({ where: { id, businessId: user.businessId }, include: { results: { include: { templateItem: true } } } });
    if (!i) throw notFound('Inspection');
    const job = await this.jobs.findForUpdate(user, i.jobCardId);
    if (!this.jobs.canWork(user, job)) throw forbidden();
    if (i.completedAt) throw conflict('This inspection is already completed');
    return { i, job };
  }

  async save(user: RequestUser, id: string, input: ResultsInput) {
    const { i } = await this.editable(user, id);
    const byId = new Map(i.results.map((r) => [r.id, r]));
    const errors: Record<string, string> = {};
    for (const [idx, r] of input.results.entries()) {
      const row = byId.get(r.id);
      if (!row) { errors[`results.${idx}`] = 'Unknown checklist item'; continue; }
      const allowed = ALLOWED_VALUES[row.responseType];
      if (allowed && r.value && !allowed.includes(r.value)) errors[`results.${idx}.value`] = `Choose ${allowed.join(' / ')}`;
    }
    if (Object.keys(errors).length) throw validationError(errors);
    await this.prisma.$transaction(async (tx) => {
      for (const r of input.results) {
        const row = byId.get(r.id)!;
        await tx.inspectionResult.update({
          where: { id: r.id },
          data: {
            ...(r.value !== undefined ? { value: r.value || null } : {}),
            ...(r.numericValue !== undefined && row.responseType === 'NUMBER' ? { numericValue: r.numericValue } : {}),
            ...(r.comment !== undefined ? { comment: r.comment } : {}),
          },
        });
      }
      await tx.inspection.update({ where: { id }, data: { ...(input.summary !== undefined ? { summary: input.summary } : {}), ...(input.remarks !== undefined ? { remarks: input.remarks } : {}) } });
      if (input.attachmentIds?.length) {
        const r = await tx.attachment.updateMany({
          where: { id: { in: input.attachmentIds }, businessId: user.businessId, uploadedById: user.id, OR: [{ inspectionId: null, jobCardId: null, equipmentId: null, serviceRequestId: null }, { inspectionId: id }] },
          data: { inspectionId: id, jobCardId: i.jobCardId, context: 'INSPECTION' },
        });
        if (r.count !== input.attachmentIds.length) throw badRequest('Some photos could not be attached');
      }
    });
    return this.get(user, id);
  }

  /** Completes the inspection; the job moves on to quotation and the customer is told. */
  async complete(user: RequestUser, id: string, input: ResultsInput) {
    await this.save(user, id, input);
    const { i, job } = await this.editable(user, id);
    const missing: Record<string, string> = {};
    for (const r of i.results) {
      if (!r.templateItem?.required) continue;
      const empty = r.responseType === 'NUMBER' ? r.numericValue == null : r.responseType === 'PHOTO' ? false : !r.value;
      if (empty) missing[`result.${r.id}`] = `${r.label} is required`;
    }
    if (!i.summary.trim()) missing.summary = 'Write a short summary of the findings';
    if (Object.keys(missing).length) throw validationError(missing, 'Complete the required checklist items');
    await this.prisma.$transaction(async (tx) => {
      const r = await tx.inspection.updateMany({ where: { id, completedAt: null }, data: { completedAt: new Date() } });
      if (!r.count) throw conflict('This inspection is already completed');
      if (job.status === 'INSPECTION_IN_PROGRESS') await this.jobs.applyTransition(tx, user, job.id, 'INSPECTION_IN_PROGRESS', 'AWAITING_QUOTATION', 'Inspection completed');
      await this.jobs.activity(tx, user, job.id, 'INSPECTION', `Inspection completed: ${i.summary}`, true);
      await this.audit.log(user, { action: 'inspection.complete', entityType: 'Inspection', entityId: id, after: { summary: i.summary } }, tx);
    });
    await this.jobs.notifyAll(user, job.id, 'job.inspection_completed', { summary: i.summary });
    return this.get(user, id);
  }
}

@StaffOnly()
@Controller()
export class InspectionsController {
  constructor(private readonly inspections: InspectionsService) {}

  @RequireAnyPermission('inspections.configure', 'jobs.read', 'jobs.work')
  @Get('inspection-templates')
  list(@CurrentUser() user: RequestUser, @Query('equipmentCategoryId') equipmentCategoryId?: string) {
    if (equipmentCategoryId && !z.string().uuid().safeParse(equipmentCategoryId).success) throw validationError({ equipmentCategoryId: 'Invalid id' });
    return this.inspections.listTemplates(user, equipmentCategoryId);
  }

  @RequirePermissions('inspections.configure')
  @Post('inspection-templates')
  create(@CurrentUser() user: RequestUser, @Body(new ZodPipe(templateSchema)) body: TemplateInput) {
    return this.inspections.saveTemplate(user, null, body);
  }

  @RequirePermissions('inspections.configure')
  @Put('inspection-templates/:id')
  update(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(templateSchema)) body: TemplateInput) {
    return this.inspections.saveTemplate(user, id, body);
  }

  @RequireAnyPermission('jobs.manage', 'jobs.work')
  @HttpCode(200)
  @Post('jobs/:id/inspections')
  start(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(z.object({ templateId: z.string().uuid().optional() }))) body: { templateId?: string }) {
    return this.inspections.start(user, id, body.templateId);
  }

  @RequireAnyPermission('jobs.read', 'jobs.work')
  @Get('inspections/:id')
  get(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.inspections.get(user, id);
  }

  @RequireAnyPermission('jobs.manage', 'jobs.work')
  @Put('inspections/:id')
  save(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(resultsSchema)) body: ResultsInput) {
    return this.inspections.save(user, id, body);
  }

  @RequireAnyPermission('jobs.manage', 'jobs.work')
  @HttpCode(200)
  @Post('inspections/:id/complete')
  complete(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(resultsSchema)) body: ResultsInput) {
    return this.inspections.complete(user, id, body);
  }
}
