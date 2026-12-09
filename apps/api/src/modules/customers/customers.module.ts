import { Body, Controller, Get, Injectable, Module, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { emailSchema, paginationSchema, phoneSchema } from '@ctf/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { conflict, CurrentUser, notFound, paged, RequirePermissions, skipTake, ZodPipe } from '../../common/http.js';
import type { RequestUser } from '../../common/request-user.js';
import { AuditService } from '../../core/audit.service.js';
import { NumberingService } from '../../core/numbering.service.js';
import { PrismaService } from '../../core/prisma.service.js';

export const customerInput = z.object({
  name: z.string().trim().min(2).max(120),
  mobile: phoneSchema,
  email: emailSchema.optional().or(z.literal('')).transform((v) => v || null),
  address: z.string().trim().max(300).optional().default(''),
  island: z.string().trim().max(120).optional().default(''),
  customerType: z.enum(['INDIVIDUAL', 'COMPANY']).default('INDIVIDUAL'),
  companyName: z.string().trim().max(160).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
});
export type CustomerInput = z.infer<typeof customerInput>;

@Injectable()
export class CustomersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly numbering: NumberingService,
    private readonly audit: AuditService,
  ) {}

  async create(user: RequestUser, input: CustomerInput) {
    const dupe = await this.prisma.customer.findFirst({
      where: { businessId: user.businessId, OR: [{ mobile: input.mobile }, ...(input.email ? [{ email: input.email }] : [])] },
      select: { code: true, name: true },
    });
    if (dupe) throw conflict(`This mobile or email already belongs to ${dupe.name} (${dupe.code})`);
    return this.prisma.$transaction(async (tx) => {
      const c = await tx.customer.create({
        data: { ...input, businessId: user.businessId, code: await this.numbering.next(user.businessId, 'CUS', tx), companyName: input.customerType === 'COMPANY' ? input.companyName ?? null : null },
      });
      await this.audit.log(user, { action: 'customer.create', entityType: 'Customer', entityId: c.id, after: c }, tx);
      return c;
    });
  }

  async update(user: RequestUser, id: string, input: Partial<CustomerInput>) {
    const before = await this.prisma.customer.findFirst({ where: { id, businessId: user.businessId } });
    if (!before) throw notFound('Customer');
    const c = await this.prisma.$transaction(async (tx) => {
      const c = await tx.customer.update({ where: { id }, data: input });
      // Keep the portal login in sync with the contact details.
      if (before.userId && (input.email || input.mobile || input.name)) {
        await tx.user.update({
          where: { id: before.userId },
          data: { ...(input.name ? { name: input.name } : {}), ...(input.email ? { email: input.email } : {}), ...(input.mobile ? { mobile: input.mobile } : {}) },
        });
      }
      await this.audit.log(user, { action: 'customer.update', entityType: 'Customer', entityId: id, before, after: c }, tx);
      return c;
    });
    return c;
  }

  async list(user: RequestUser, q: { page: number; pageSize: number; q?: string }) {
    const where: Prisma.CustomerWhereInput = {
      businessId: user.businessId,
      ...(q.q
        ? { OR: [
            { name: { contains: q.q, mode: 'insensitive' } },
            { code: { contains: q.q, mode: 'insensitive' } },
            { mobile: { contains: q.q.replace(/\s/g, '') } },
            { email: { contains: q.q, mode: 'insensitive' } },
            { companyName: { contains: q.q, mode: 'insensitive' } },
          ] }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.customer.findMany({
        where, orderBy: { createdAt: 'desc' }, ...skipTake(q.page, q.pageSize),
        include: { _count: { select: { equipment: true, serviceRequests: true, jobCards: true } } },
      }),
      this.prisma.customer.count({ where }),
    ]);
    return paged(items, total, q.page, q.pageSize);
  }

  async get(user: RequestUser, id: string) {
    const c = await this.prisma.customer.findFirst({
      where: { id, businessId: user.businessId },
      include: {
        user: { select: { id: true, lastLoginAt: true, status: true } },
        equipment: { orderBy: { createdAt: 'desc' }, include: { category: { select: { name: true, icon: true } } } },
        serviceRequests: { orderBy: { createdAt: 'desc' }, take: 50, select: { id: true, number: true, status: true, createdAt: true, service: { select: { name: true } } } },
        jobCards: { orderBy: { receivedAt: 'desc' }, take: 50, select: { id: true, number: true, status: true, receivedAt: true, service: { select: { name: true } } } },
        invoices: { where: { status: 'ISSUED' }, orderBy: { issuedAt: 'desc' }, take: 50, select: { id: true, number: true, total: true, balance: true, paymentStatus: true, issuedAt: true, currency: true } },
      },
    });
    if (!c) throw notFound('Customer');
    const communications = await this.prisma.notification.findMany({
      where: { customerId: id, channel: { in: ['EMAIL', 'WHATSAPP', 'SMS'] } },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: { id: true, channel: true, subject: true, status: true, recipient: true, createdAt: true, sentAt: true, lastError: true },
    });
    const outstanding = c.invoices.reduce((s, i) => s + i.balance, 0);
    return { ...c, communications, outstanding };
  }
}

@Controller('customers')
export class CustomersController {
  constructor(private readonly customers: CustomersService) {}

  @RequirePermissions('customers.read')
  @Get()
  list(@CurrentUser() user: RequestUser, @Query(new ZodPipe(paginationSchema)) q: z.infer<typeof paginationSchema>) {
    return this.customers.list(user, q);
  }

  @RequirePermissions('customers.read')
  @Get(':id')
  get(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.customers.get(user, id);
  }

  @RequirePermissions('customers.write')
  @Post()
  create(@CurrentUser() user: RequestUser, @Body(new ZodPipe(customerInput)) body: CustomerInput) {
    return this.customers.create(user, body);
  }

  @RequirePermissions('customers.write')
  @Patch(':id')
  update(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(customerInput.partial())) body: Partial<CustomerInput>) {
    return this.customers.update(user, id, body);
  }
}

@Module({ controllers: [CustomersController], providers: [CustomersService], exports: [CustomersService] })
export class CustomersModule {}
