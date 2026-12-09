import { Body, Controller, Get, Module, Param, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { emailSchema, phoneSchema } from '@ctf/shared';
import { notFound, Public, ZodPipe } from '../../common/http.js';
import { BusinessService } from '../../core/business.service.js';
import { PrismaService } from '../../core/prisma.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';

const contactSchema = z
  .object({
    name: z.string().trim().min(2, 'Enter your name').max(120),
    email: emailSchema.optional().or(z.literal('')),
    phone: phoneSchema.optional().or(z.literal('')),
    message: z.string().trim().min(5, 'Enter a message').max(3000),
    /** Honeypot: real users leave it empty. */
    website: z.string().max(0).optional().or(z.literal('')),
  })
  .refine((v) => v.email || v.phone, { message: 'Enter an email or phone number', path: ['email'] });

const SERVICE_SELECT = {
  id: true, name: true, slug: true, description: true, durationMinutes: true, priceType: true, price: true,
  bookingMethod: true, bookingSuspended: true, serviceMethods: true, warrantyDays: true,
} as const;

/** Public website data. Read-only, no personal data. */
@Public()
@Controller('public')
export class PublicController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly business: BusinessService,
    private readonly notifications: NotificationsService,
  ) {}

  @Get('business')
  async info() {
    const id = await this.business.defaultBusinessId();
    const [b, hours, hoursText, locations, methods] = await Promise.all([
      this.prisma.business.findUniqueOrThrow({
        where: { id },
        select: { name: true, tagline: true, logoUrl: true, email: true, phone: true, whatsapp: true, address: true, mapUrl: true, currency: true, timezone: true },
      }),
      this.prisma.workingHours.findMany({ where: { businessId: id }, orderBy: { weekday: 'asc' }, select: { weekday: true, opensAt: true, closesAt: true, isClosed: true } }),
      this.business.setting(id, 'business.operatingHoursText', ''),
      this.prisma.location.findMany({ where: { businessId: id, isActive: true }, orderBy: { sortOrder: 'asc' }, select: { name: true, atoll: true, onSiteAvailable: true } }),
      this.prisma.paymentMethod.findMany({ where: { businessId: id, isActive: true }, orderBy: { sortOrder: 'asc' }, select: { code: true, name: true } }),
    ]);
    return { ...b, hours, hoursText, locations, paymentMethods: methods };
  }

  @Get('catalogue')
  async catalogue() {
    const businessId = await this.business.defaultBusinessId();
    return this.prisma.serviceCategory.findMany({
      where: { businessId, isActive: true },
      orderBy: { sortOrder: 'asc' },
      select: {
        id: true, name: true, slug: true, description: true, icon: true, imageUrl: true, equipmentCategoryId: true,
        services: { where: { isPublished: true }, orderBy: { sortOrder: 'asc' }, select: SERVICE_SELECT },
      },
    });
  }

  @Get('catalogue/:slug')
  async category(@Param('slug') slug: string) {
    const businessId = await this.business.defaultBusinessId();
    const cat = await this.prisma.serviceCategory.findFirst({
      where: { businessId, slug: slug.slice(0, 80), isActive: true },
      select: {
        id: true, name: true, slug: true, description: true, icon: true, imageUrl: true, equipmentCategoryId: true,
        services: { where: { isPublished: true }, orderBy: { sortOrder: 'asc' }, select: SERVICE_SELECT },
      },
    });
    if (!cat) throw notFound('Service category');
    return cat;
  }

  @Get('equipment-categories')
  async equipmentCategories() {
    const businessId = await this.business.defaultBusinessId();
    return this.prisma.equipmentCategory.findMany({
      where: { businessId, isActive: true },
      orderBy: { sortOrder: 'asc' },
      select: { id: true, name: true, slug: true, icon: true, meterType: true, fieldDefinitions: true, types: { where: { isActive: true }, select: { id: true, name: true }, orderBy: { name: 'asc' } } },
    });
  }

  @Get('testimonials')
  async testimonials() {
    const businessId = await this.business.defaultBusinessId();
    const rows = await this.prisma.customerFeedback.findMany({
      where: { businessId, isPublished: true, rating: { gte: 4 } },
      orderBy: { createdAt: 'desc' },
      take: 6,
      select: { id: true, rating: true, comment: true, createdAt: true, customer: { select: { name: true, island: true } }, jobCard: { select: { service: { select: { name: true } } } } },
    });
    // Only first name + initial is published.
    return rows.map((r) => {
      const [first, last] = r.customer.name.split(/\s+/);
      return { id: r.id, rating: r.rating, comment: r.comment, name: `${first}${last ? ` ${last[0]}.` : ''}`, island: r.customer.island, service: r.jobCard?.service.name ?? null };
    });
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('contact')
  async contact(@Body(new ZodPipe(contactSchema)) body: z.infer<typeof contactSchema>) {
    if (body.website) return { ok: true };
    const businessId = await this.business.defaultBusinessId();
    const msg = await this.prisma.contactMessage.create({
      data: { businessId, name: body.name, email: body.email || '', phone: body.phone || '', message: body.message },
    });
    await this.notifications.emit({
      businessId, event: 'contact.message', link: '/workshop/messages',
      vars: { name: body.name, contact: [body.phone, body.email].filter(Boolean).join(' / '), message: body.message.slice(0, 300) },
    });
    return { ok: true, id: msg.id };
  }
}

@Module({ controllers: [PublicController] })
export class PublicModule {}
