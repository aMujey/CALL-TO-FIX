import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import QRCode from 'qrcode';
import { validateCustomFields, type EquipmentInput, type FieldDefinition } from '@ctf/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { forbidden, notFound, paged, skipTake, validationError } from '../../common/http.js';
import type { RequestUser } from '../../common/request-user.js';
import { dateOnly } from '../../common/time.js';
import { AuditService } from '../../core/audit.service.js';
import { config } from '../../core/config.js';
import { NumberingService } from '../../core/numbering.service.js';
import { PrismaService } from '../../core/prisma.service.js';

const LIST_INCLUDE = {
  category: { select: { id: true, name: true, icon: true, slug: true, meterType: true } },
  type: { select: { id: true, name: true } },
  customer: { select: { id: true, code: true, name: true, mobile: true } },
  attachments: { where: { kind: 'PHOTO' as const }, select: { id: true }, take: 1, orderBy: { createdAt: 'asc' as const } },
  _count: { select: { jobCards: true, serviceRequests: true } },
} satisfies Prisma.EquipmentInclude;

@Injectable()
export class EquipmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly numbering: NumberingService,
    private readonly audit: AuditService,
  ) {}

  /** Customers see their own equipment; staff need equipment.read. Technicians see equipment on their jobs. */
  scope(user: RequestUser): Prisma.EquipmentWhereInput {
    if (user.kind === 'CUSTOMER') return { businessId: user.businessId, customerId: user.customerId ?? '' };
    if (user.permissions.has('equipment.read')) return { businessId: user.businessId };
    if (user.technicianId) {
      return { businessId: user.businessId, jobCards: { some: { assignments: { some: { technicianId: user.technicianId, removedAt: null } } } } };
    }
    throw forbidden();
  }

  private async clean(businessId: string, input: EquipmentInput) {
    const category = await this.prisma.equipmentCategory.findFirst({ where: { id: input.categoryId, businessId, isActive: true } });
    if (!category) throw validationError({ categoryId: 'Select an equipment category' });
    if (input.typeId) {
      const t = await this.prisma.equipmentType.findFirst({ where: { id: input.typeId, categoryId: category.id } });
      if (!t) throw validationError({ typeId: 'Select a valid equipment type' });
    }
    const defs = (category.fieldDefinitions ?? []) as FieldDefinition[];
    const cf = validateCustomFields(defs, input.customFields as Record<string, unknown>);
    if (!cf.valid) throw validationError(Object.fromEntries(Object.entries(cf.errors).map(([k, v]) => [`customFields.${k}`, v])));
    const meterKey = category.meterType === 'MILEAGE_KM' ? 'mileage' : category.meterType === 'RUNNING_HOURS' ? 'operatingHours' : null;
    const meter = meterKey && typeof cf.values[meterKey] === 'number' ? Math.round(cf.values[meterKey] as number) : undefined;
    return {
      category,
      data: {
        categoryId: category.id,
        typeId: input.typeId ?? null,
        name: input.name || null,
        brand: input.brand ?? '',
        model: input.model ?? '',
        serialNumber: input.serialNumber ?? '',
        purchaseDate: input.purchaseDate ? dateOnly(input.purchaseDate) : null,
        installationDate: input.installationDate ? dateOnly(input.installationDate) : null,
        warrantyExpiry: input.warrantyExpiry ? dateOnly(input.warrantyExpiry) : null,
        location: input.location ?? '',
        remarks: input.remarks ?? '',
        customFields: cf.values,
        ...(meter !== undefined ? { meterReading: meter } : {}),
      },
    };
  }

  async create(user: RequestUser, customerId: string, input: EquipmentInput, photoIds: string[] = []) {
    const { data } = await this.clean(user.businessId, input);
    const created = await this.prisma.$transaction(async (tx) => {
      const eq = await tx.equipment.create({
        data: {
          ...data, businessId: user.businessId, customerId,
          code: await this.numbering.next(user.businessId, 'EQ', tx),
          qrToken: randomBytes(16).toString('base64url'),
        },
      });
      if (photoIds.length) {
        await tx.attachment.updateMany({
          where: { id: { in: photoIds }, businessId: user.businessId, uploadedById: user.id, equipmentId: null, serviceRequestId: null, jobCardId: null },
          data: { equipmentId: eq.id },
        });
      }
      // Apply default maintenance plans for this category.
      const plans = await tx.maintenancePlan.findMany({ where: { businessId: user.businessId, equipmentCategoryId: data.categoryId, isActive: true, autoApply: true } });
      for (const p of plans) {
        await tx.maintenanceSchedule.create({
          data: {
            businessId: user.businessId, equipmentId: eq.id, planId: p.id, serviceId: p.serviceId,
            intervalType: p.intervalType, intervalValue: p.intervalValue, reminderLeadDays: p.reminderLeadDays,
            lastMeter: eq.meterReading,
            // First due date is unknown until the first service (or set by staff); meter-based uses current reading.
            nextDueMeter: (p.intervalType === 'MILEAGE_KM' || p.intervalType === 'RUNNING_HOURS') && eq.meterReading != null ? eq.meterReading + p.intervalValue : null,
          },
        });
      }
      await this.audit.log(user, { action: 'equipment.create', entityType: 'Equipment', entityId: eq.id, after: eq }, tx);
      return eq;
    });
    return this.get(user, created.id);
  }

  async update(user: RequestUser, id: string, input: EquipmentInput) {
    const existing = await this.prisma.equipment.findFirst({ where: { id, ...this.scope(user) } });
    if (!existing) throw notFound('Equipment');
    if (user.kind === 'STAFF' && !user.permissions.has('equipment.write')) throw forbidden();
    const { data } = await this.clean(user.businessId, input);
    const updated = await this.prisma.equipment.update({ where: { id }, data });
    await this.audit.log(user, { action: 'equipment.update', entityType: 'Equipment', entityId: id, before: existing, after: updated });
    return this.get(user, id);
  }

  async archive(user: RequestUser, id: string) {
    const existing = await this.prisma.equipment.findFirst({ where: { id, ...this.scope(user) } });
    if (!existing) throw notFound('Equipment');
    // History must stay linked to the item, so equipment is archived, never deleted.
    await this.prisma.equipment.update({ where: { id }, data: { isActive: false } });
    await this.audit.log(user, { action: 'equipment.archive', entityType: 'Equipment', entityId: id });
  }

  async list(user: RequestUser, q: { page: number; pageSize: number; q?: string; customerId?: string; categoryId?: string; includeArchived?: boolean }) {
    const where: Prisma.EquipmentWhereInput = {
      ...this.scope(user),
      ...(q.includeArchived ? {} : { isActive: true }),
      ...(q.customerId && user.kind === 'STAFF' ? { customerId: q.customerId } : {}),
      ...(q.categoryId ? { categoryId: q.categoryId } : {}),
      ...(q.q
        ? { OR: [
            { code: { contains: q.q, mode: 'insensitive' } },
            { name: { contains: q.q, mode: 'insensitive' } },
            { brand: { contains: q.q, mode: 'insensitive' } },
            { model: { contains: q.q, mode: 'insensitive' } },
            { serialNumber: { contains: q.q, mode: 'insensitive' } },
            { customer: { name: { contains: q.q, mode: 'insensitive' } } },
          ] }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.equipment.findMany({ where, include: LIST_INCLUDE, orderBy: { createdAt: 'desc' }, ...skipTake(q.page, q.pageSize) }),
      this.prisma.equipment.count({ where }),
    ]);
    return paged(items, total, q.page, q.pageSize);
  }

  /** Full equipment profile (Part 6.4) including its permanent service history. */
  async get(user: RequestUser, id: string) {
    const eq = await this.prisma.equipment.findFirst({
      where: { id, ...this.scope(user) },
      include: {
        ...LIST_INCLUDE,
        category: { select: { id: true, name: true, icon: true, slug: true, meterType: true, fieldDefinitions: true } },
        attachments: { select: { id: true, fileName: true, kind: true, mimeType: true, createdAt: true }, orderBy: { createdAt: 'asc' } },
        serviceRequests: {
          orderBy: { createdAt: 'desc' },
          select: { id: true, number: true, status: true, createdAt: true, problemDescription: true, service: { select: { name: true } } },
        },
        jobCards: {
          orderBy: { receivedAt: 'desc' },
          select: {
            id: true, number: true, status: true, receivedAt: true, closedAt: true, workPerformed: true, identifiedFaults: true,
            service: { select: { name: true } },
            parts: { where: { returnedAt: null }, select: { id: true, description: true, quantity: true, createdAt: true } },
            inspections: { where: { completedAt: { not: null } }, select: { id: true, completedAt: true, summary: true } },
          },
        },
        invoices: {
          where: { status: { not: 'DRAFT' } },
          orderBy: { issuedAt: 'desc' },
          select: { id: true, number: true, total: true, balance: true, paymentStatus: true, issuedAt: true, currency: true },
        },
        warranties: { orderBy: { endsOn: 'desc' }, select: { id: true, type: true, startsOn: true, endsOn: true, coveredComponents: true, status: true, jobCard: { select: { number: true } } } },
        maintenanceSchedules: {
          where: { status: 'ACTIVE' },
          select: { id: true, intervalType: true, intervalValue: true, nextDueOn: true, nextDueMeter: true, lastServiceOn: true, serviceId: true, plan: { select: { name: true } } },
        },
      },
    });
    if (!eq) throw notFound('Equipment');
    const services = await this.prisma.service.findMany({
      where: { id: { in: eq.maintenanceSchedules.map((m) => m.serviceId) } },
      select: { id: true, name: true },
    });
    return {
      ...eq,
      qrUrl: `${config().PUBLIC_WEB_URL}/q/${eq.qrToken}`,
      maintenanceSchedules: eq.maintenanceSchedules.map((m) => ({ ...m, service: services.find((s) => s.id === m.serviceId) ?? null })),
    };
  }

  async qrPng(user: RequestUser, id: string): Promise<Buffer> {
    const eq = await this.prisma.equipment.findFirst({ where: { id, ...this.scope(user) }, select: { qrToken: true } });
    if (!eq) throw notFound('Equipment');
    return QRCode.toBuffer(`${config().PUBLIC_WEB_URL}/q/${eq.qrToken}`, { width: 512, margin: 2, errorCorrectionLevel: 'M' });
  }

  /** Resolve a scanned QR token. Only the owner or authorised staff get the record id. */
  async resolveQr(user: RequestUser, token: string) {
    const eq = await this.prisma.equipment.findFirst({ where: { qrToken: token, ...this.scope(user) }, select: { id: true } });
    if (!eq) throw notFound('Equipment');
    return { id: eq.id };
  }
}
