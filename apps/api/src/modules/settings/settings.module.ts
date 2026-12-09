import { Body, Controller, Delete, Get, Injectable, Module, Param, ParseUUIDPipe, Patch, Post, Put } from '@nestjs/common';
import { z } from 'zod';
import { ServiceMethod } from '@ctf/shared';
import { conflict, CurrentUser, notFound, RequirePermissions, StaffOnly, validationError, ZodPipe } from '../../common/http.js';
import type { RequestUser } from '../../common/request-user.js';
import { dateOnly } from '../../common/time.js';
import { AuditService } from '../../core/audit.service.js';
import { PrismaService } from '../../core/prisma.service.js';

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');
const businessSchema = z.object({
  name: z.string().trim().min(2).max(120),
  legalName: z.string().trim().max(160).nullable(),
  tagline: z.string().trim().max(200).nullable(),
  email: z.string().trim().email().nullable().or(z.literal('').transform(() => null)),
  phone: z.string().trim().max(40).nullable(),
  whatsapp: z.string().trim().max(40).nullable(),
  address: z.string().trim().max(300).nullable(),
  mapUrl: z.string().trim().url().nullable().or(z.literal('').transform(() => null)),
  taxName: z.string().trim().min(1).max(20),
  taxRateBps: z.number().int().min(0).max(5000),
  taxEnabled: z.boolean(),
  pricesIncludeTax: z.boolean(),
  taxRegistrationNo: z.string().trim().max(60).nullable(),
}).partial();

const hoursSchema = z.object({
  days: z.array(z.object({ weekday: z.number().int().min(0).max(6), opensAt: hhmm, closesAt: hhmm, isClosed: z.boolean() })).length(7),
}).superRefine((v, ctx) => {
  v.days.forEach((d, i) => { if (!d.isClosed && d.opensAt >= d.closesAt) ctx.addIssue({ code: 'custom', path: ['days', i, 'closesAt'], message: 'Closing time must be after opening time' }); });
  if (new Set(v.days.map((d) => d.weekday)).size !== 7) ctx.addIssue({ code: 'custom', path: ['days'], message: 'Give each weekday once' });
});
const holidaySchema = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), name: z.string().trim().min(2).max(120) });
const serviceSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(4000),
  durationMinutes: z.number().int().min(15).max(24 * 60),
  priceType: z.enum(['FIXED', 'FROM', 'ON_INSPECTION']),
  price: z.number().int().min(0).nullable(),
  bookingMethod: z.enum(['AUTOMATIC', 'CONFIRMATION_REQUIRED']),
  bookingSuspended: z.boolean(),
  suspendedReason: z.string().trim().max(300).nullable(),
  serviceMethods: z.array(ServiceMethod).min(1),
  warrantyDays: z.number().int().min(0).max(3650).nullable(),
  isPublished: z.boolean(),
}).partial();

/** Whitelisted configurable values (ASSUMPTIONS.md documents the defaults). */
const VALUE_SCHEMAS: Record<string, z.ZodType> = {
  'booking.slotMinutes': z.number().int().refine((n) => [15, 20, 30, 45, 60].includes(n), 'Choose 15, 20, 30, 45 or 60'),
  'booking.leadTimeHours': z.number().int().min(0).max(168),
  'booking.maxDaysAhead': z.number().int().min(1).max(365),
  'booking.defaultTravelBufferMinutes': z.number().int().min(0).max(480),
  'quotation.validityDays': z.number().int().min(1).max(365),
  'warranty.defaultLabourDays': z.number().int().min(0).max(3650),
  'warranty.defaultPartsDays': z.number().int().min(0).max(3650),
  'invoice.dueDays': z.number().int().min(0).max(365),
  'business.operatingHoursText': z.string().trim().max(200),
  'website.testimonialsEnabled': z.boolean(),
};

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  async overview(user: RequestUser) {
    const [business, hours, holidays, values, locations] = await Promise.all([
      this.prisma.business.findUniqueOrThrow({ where: { id: user.businessId } }),
      this.prisma.workingHours.findMany({ where: { businessId: user.businessId }, orderBy: { weekday: 'asc' } }),
      this.prisma.holiday.findMany({ where: { businessId: user.businessId, date: { gte: dateOnly(new Date().toISOString().slice(0, 10)) } }, orderBy: { date: 'asc' } }),
      this.prisma.setting.findMany({ where: { businessId: user.businessId, key: { in: Object.keys(VALUE_SCHEMAS) } } }),
      this.prisma.location.findMany({ where: { businessId: user.businessId }, orderBy: { name: 'asc' } }),
    ]);
    return { business, hours, holidays, values: Object.fromEntries(values.map((v) => [v.key, v.value])), locations };
  }

  async updateBusiness(user: RequestUser, input: z.infer<typeof businessSchema>) {
    const before = await this.prisma.business.findUniqueOrThrow({ where: { id: user.businessId } });
    return this.prisma.$transaction(async (tx) => {
      const after = await tx.business.update({ where: { id: user.businessId }, data: input });
      await this.audit.log(user, { action: 'settings.business', entityType: 'Business', entityId: user.businessId, before, after: input }, tx);
      return after;
    });
  }

  async setHours(user: RequestUser, input: z.infer<typeof hoursSchema>) {
    const before = await this.prisma.workingHours.findMany({ where: { businessId: user.businessId } });
    await this.prisma.$transaction(async (tx) => {
      for (const d of input.days) {
        await tx.workingHours.upsert({ where: { businessId_weekday: { businessId: user.businessId, weekday: d.weekday } }, update: d, create: { ...d, businessId: user.businessId } });
      }
      await this.audit.log(user, { action: 'settings.working_hours', entityType: 'Business', entityId: user.businessId, before, after: input.days }, tx);
    });
    return this.prisma.workingHours.findMany({ where: { businessId: user.businessId }, orderBy: { weekday: 'asc' } });
  }

  async addHoliday(user: RequestUser, input: z.infer<typeof holidaySchema>) {
    const exists = await this.prisma.holiday.findUnique({ where: { businessId_date: { businessId: user.businessId, date: dateOnly(input.date) } } });
    if (exists) throw conflict('A holiday is already set for that date');
    return this.prisma.$transaction(async (tx) => {
      const h = await tx.holiday.create({ data: { businessId: user.businessId, date: dateOnly(input.date), name: input.name } });
      await this.audit.log(user, { action: 'settings.holiday_add', entityType: 'Holiday', entityId: h.id, after: h }, tx);
      return h;
    });
  }

  async removeHoliday(user: RequestUser, id: string) {
    const h = await this.prisma.holiday.findFirst({ where: { id, businessId: user.businessId } });
    if (!h) throw notFound('Holiday');
    await this.prisma.$transaction(async (tx) => {
      await tx.holiday.delete({ where: { id } });
      await this.audit.log(user, { action: 'settings.holiday_remove', entityType: 'Holiday', entityId: id, before: h }, tx);
    });
    return { ok: true };
  }

  async setValues(user: RequestUser, values: Record<string, unknown>) {
    const errors: Record<string, string> = {};
    const parsed: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(values)) {
      const schema = VALUE_SCHEMAS[k];
      if (!schema) { errors[k] = 'Unknown setting'; continue; }
      const r = schema.safeParse(v);
      if (!r.success) errors[k] = r.error.issues[0]?.message ?? 'Invalid value';
      else parsed[k] = r.data;
    }
    if (Object.keys(errors).length) throw validationError(errors);
    await this.prisma.$transaction(async (tx) => {
      for (const [key, value] of Object.entries(parsed)) {
        const before = await tx.setting.findUnique({ where: { businessId_key: { businessId: user.businessId, key } } });
        await tx.setting.upsert({ where: { businessId_key: { businessId: user.businessId, key } }, update: { value: value as never }, create: { businessId: user.businessId, key, value: value as never } });
        await this.audit.log(user, { action: 'settings.value', entityType: 'Setting', entityId: user.businessId, before: { [key]: before?.value }, after: { [key]: value } }, tx);
      }
    });
    return this.overview(user);
  }

  listServices(user: RequestUser) {
    return this.prisma.service.findMany({
      where: { businessId: user.businessId },
      include: { category: { select: { id: true, name: true } }, skills: { include: { skill: { select: { id: true, name: true } } } } },
      orderBy: [{ category: { sortOrder: 'asc' } }, { sortOrder: 'asc' }],
    });
  }

  async updateService(user: RequestUser, id: string, input: z.infer<typeof serviceSchema>) {
    const before = await this.prisma.service.findFirst({ where: { id, businessId: user.businessId } });
    if (!before) throw notFound('Service');
    const priceType = input.priceType ?? before.priceType;
    const price = input.price !== undefined ? input.price : before.price;
    if (priceType !== 'ON_INSPECTION' && price == null) throw validationError({ price: 'Enter a price for fixed or starting-from pricing' });
    if (input.bookingSuspended && !(input.suspendedReason ?? before.suspendedReason)) throw validationError({ suspendedReason: 'Give a reason customers will see' });
    return this.prisma.$transaction(async (tx) => {
      const after = await tx.service.update({ where: { id }, data: { ...input, ...(input.bookingSuspended === false ? { suspendedReason: null } : {}) } });
      await this.audit.log(user, { action: 'settings.service', entityType: 'Service', entityId: id, before, after: input }, tx);
      return after;
    });
  }
}

@StaffOnly()
@Controller('settings')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @RequirePermissions('settings.manage')
  @Get()
  overview(@CurrentUser() user: RequestUser) {
    return this.settings.overview(user);
  }

  @RequirePermissions('settings.manage')
  @Patch('business')
  business(@CurrentUser() user: RequestUser, @Body(new ZodPipe(businessSchema)) body: z.infer<typeof businessSchema>) {
    return this.settings.updateBusiness(user, body);
  }

  @RequirePermissions('settings.manage')
  @Put('working-hours')
  hours(@CurrentUser() user: RequestUser, @Body(new ZodPipe(hoursSchema)) body: z.infer<typeof hoursSchema>) {
    return this.settings.setHours(user, body);
  }

  @RequirePermissions('settings.manage')
  @Post('holidays')
  addHoliday(@CurrentUser() user: RequestUser, @Body(new ZodPipe(holidaySchema)) body: z.infer<typeof holidaySchema>) {
    return this.settings.addHoliday(user, body);
  }

  @RequirePermissions('settings.manage')
  @Delete('holidays/:id')
  removeHoliday(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.settings.removeHoliday(user, id);
  }

  @RequirePermissions('settings.manage')
  @Put('values')
  values(@CurrentUser() user: RequestUser, @Body(new ZodPipe(z.record(z.string(), z.unknown()))) body: Record<string, unknown>) {
    return this.settings.setValues(user, body);
  }

  @RequirePermissions('settings.manage')
  @Get('services')
  services(@CurrentUser() user: RequestUser) {
    return this.settings.listServices(user);
  }

  @RequirePermissions('settings.manage')
  @Patch('services/:id')
  updateService(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(serviceSchema)) body: z.infer<typeof serviceSchema>) {
    return this.settings.updateService(user, id, body);
  }
}

@Module({ controllers: [SettingsController], providers: [SettingsService] })
export class SettingsModule {}
