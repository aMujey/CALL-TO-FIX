import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { JobCardStatus } from '@ctf/shared';
import { CurrentUser, CustomerOnly, RequireAnyPermission, RequirePermissions, StaffOnly, validationError, ZodPipe } from '../../common/http.js';
import type { RequestUser } from '../../common/request-user.js';
import { JobCardsService, SECTIONS, type Section } from './job-cards.service.js';

export const qbool = z.enum(['true', 'false', '1', '0']).transform((v) => v === 'true' || v === '1');

const listSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(100).optional(),
  status: z.string().max(400).optional(),
  technicianId: z.string().uuid().optional(),
  customerId: z.string().uuid().optional(),
  open: qbool.optional(),
  overdue: qbool.optional(),
});
type ListQuery = z.infer<typeof listSchema>;

const createSchema = z.object({
  serviceRequestId: z.string().uuid().optional(),
  customerId: z.string().uuid().optional(),
  equipmentId: z.string().uuid().optional(),
  serviceId: z.string().uuid().optional(),
  receivingCondition: z.string().trim().max(2000).optional(),
  visibleDamage: z.string().trim().max(2000).optional(),
  accessoriesReceived: z.string().trim().max(2000).optional(),
  customerComplaint: z.string().trim().max(4000).optional(),
  customerRemarks: z.string().trim().max(2000).optional(),
  meterReadingIn: z.number().int().min(0).nullable().optional(),
  expectedCompletionAt: z.string().datetime({ offset: true }).nullable().optional(),
  technicianIds: z.array(z.string().uuid()).max(10).optional(),
});

const text = (max = 4000) => z.string().trim().max(max);
const SECTION_SCHEMAS: Record<Section, z.ZodType<Record<string, unknown>>> = {
  general: z.object({
    expectedCompletionAt: z.string().datetime({ offset: true }).nullable().optional(),
    serviceLocation: text(300).optional(),
    priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'EMERGENCY']).optional(),
  }),
  receiving: z.object({
    receivingCondition: text().optional(), visibleDamage: text().optional(), accessoriesReceived: text().optional(),
    customerComplaint: text().optional(), customerRemarks: text().optional(), meterReadingIn: z.number().int().min(0).nullable().optional(),
  }),
  diagnosis: z.object({
    identifiedFaults: text().optional(), probableCause: text().optional(), recommendedRepair: text().optional(),
    requiredParts: text().optional(), estimatedLabourMinutes: z.number().int().min(0).max(100000).nullable().optional(),
  }),
  execution: z.object({ workPerformed: text(8000).optional(), technicianRemarks: text().optional() }),
  testing: z.object({ testingProcedure: text().optional(), testResults: text().optional(), completionRemarks: text().optional() }),
};

const statusSchema = z.object({
  to: z.enum(Object.values(JobCardStatus) as [string, ...string[]]),
  note: z.string().trim().max(1000).optional().default(''),
  handoverTo: z.string().trim().max(200).optional(),
});
const assignSchema = z.object({ technicianId: z.string().uuid(), isLead: z.boolean().optional().default(false) });
const noteSchema = z.object({ message: z.string().trim().min(1).max(4000), isPublic: z.boolean().optional().default(false) });
const attachSchema = z.object({
  attachmentIds: z.array(z.string().uuid()).min(1).max(20),
  context: z.enum(['RECEIVING', 'INSPECTION', 'WORK', 'COMPLETION', 'OTHER']).default('WORK'),
});

@StaffOnly()
@Controller('jobs')
export class JobCardsController {
  constructor(private readonly jobs: JobCardsService) {}

  @RequireAnyPermission('jobs.read', 'jobs.work')
  @Get()
  list(@CurrentUser() user: RequestUser, @Query(new ZodPipe(listSchema)) q: ListQuery) {
    return this.jobs.list(user, q);
  }

  @RequireAnyPermission('jobs.read', 'jobs.work')
  @Get(':id')
  get(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.jobs.get(user, id);
  }

  @RequirePermissions('jobs.manage')
  @Post()
  create(@CurrentUser() user: RequestUser, @Body(new ZodPipe(createSchema)) body: z.infer<typeof createSchema>) {
    return this.jobs.create(user, body);
  }

  @RequireAnyPermission('jobs.manage', 'jobs.work')
  @Patch(':id/sections/:section')
  updateSection(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Param('section') section: string, @Body() body: unknown) {
    if (!(section in SECTIONS)) throw validationError({ section: 'Unknown section' });
    const data = new ZodPipe(SECTION_SCHEMAS[section as Section]).transform(body);
    return this.jobs.updateSection(user, id, section as Section, data);
  }

  @RequireAnyPermission('jobs.manage', 'jobs.work', 'jobs.quality')
  @HttpCode(200)
  @Post(':id/status')
  status(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(statusSchema)) body: z.infer<typeof statusSchema>) {
    return this.jobs.changeStatus(user, id, body.to as JobCardStatus, body.note, { handoverTo: body.handoverTo });
  }

  @RequirePermissions('jobs.manage')
  @HttpCode(200)
  @Post(':id/assignments')
  assign(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(assignSchema)) body: z.infer<typeof assignSchema>) {
    return this.jobs.assign(user, id, body.technicianId, body.isLead);
  }

  @RequirePermissions('jobs.manage')
  @Delete(':id/assignments/:technicianId')
  unassign(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Param('technicianId', ParseUUIDPipe) technicianId: string) {
    return this.jobs.unassign(user, id, technicianId);
  }

  @RequirePermissions('jobs.work')
  @HttpCode(200)
  @Post(':id/accept')
  accept(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.jobs.acceptAssignment(user, id);
  }

  @RequireAnyPermission('jobs.manage', 'jobs.work')
  @HttpCode(200)
  @Post(':id/notes')
  note(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(noteSchema)) body: z.infer<typeof noteSchema>) {
    return this.jobs.addNote(user, id, body.message, body.isPublic);
  }

  @RequireAnyPermission('jobs.manage', 'jobs.work')
  @HttpCode(200)
  @Post(':id/attachments')
  attach(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(attachSchema)) body: z.infer<typeof attachSchema>) {
    return this.jobs.attach(user, id, body.attachmentIds, body.context);
  }
}

/** Customer view of their own jobs (internal remarks hidden by the service). */
@CustomerOnly()
@Controller('portal/jobs')
export class PortalJobsController {
  constructor(private readonly jobs: JobCardsService) {}

  @Get()
  list(@CurrentUser() user: RequestUser, @Query(new ZodPipe(listSchema)) q: ListQuery) {
    return this.jobs.list(user, q);
  }

  @Get(':id')
  get(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.jobs.get(user, id);
  }
}
