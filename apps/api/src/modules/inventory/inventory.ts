import { Body, Controller, Get, HttpCode, Injectable, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { lineGross } from '@ctf/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { conflict, CurrentUser, notFound, paged, RequireAnyPermission, RequirePermissions, skipTake, StaffOnly, validationError, ZodPipe } from '../../common/http.js';
import type { RequestUser } from '../../common/request-user.js';
import { AuditService } from '../../core/audit.service.js';
import { NumberingService } from '../../core/numbering.service.js';
import { PrismaService } from '../../core/prisma.service.js';
import { qbool } from '../job-cards/job-cards.controller.js';
import { num, qtySchema, StockService } from './stock.service.js';

const money = z.number().int().min(0).max(1_000_000_000);
const text = (max: number) => z.string().trim().max(max).optional().default('');

const supplierSchema = z.object({
  name: z.string().trim().min(2, 'Enter the supplier name').max(150),
  contact: text(150), phone: text(40), email: z.union([z.literal(''), z.email('Enter a valid email')]).optional().default(''),
  address: text(500), isActive: z.boolean().optional().default(true),
});
type SupplierInput = z.infer<typeof supplierSchema>;

const itemSchema = z.object({
  sku: z.string().trim().min(1, 'Enter a part number / SKU').max(60),
  description: z.string().trim().min(2, 'Describe the item').max(300),
  category: z.string().trim().max(80).optional().default('Spare part'),
  brand: text(80), compatibleEquipment: text(300),
  supplierId: z.uuid().nullable().optional(),
  unit: z.string().trim().min(1).max(20).optional().default('pcs'),
  purchasePrice: money.optional().default(0),
  sellingPrice: money.optional().default(0),
  minimumStock: z.number().min(0).max(1_000_000).optional().default(0),
  storageLocation: text(120),
  isConsumable: z.boolean().optional().default(false),
  isActive: z.boolean().optional().default(true),
});
const createItemSchema = itemSchema.extend({ openingStock: z.number().min(0).max(1_000_000).optional().default(0) });
type ItemInput = z.infer<typeof itemSchema>;

const adjustSchema = z.object({
  type: z.enum(['ADJUSTMENT', 'DAMAGED', 'RETURN_TO_SUPPLIER']),
  /** For ADJUSTMENT: signed change. For DAMAGED / RETURN_TO_SUPPLIER: quantity removed. */
  quantity: z.number().refine((q) => q !== 0, 'Quantity cannot be zero').refine((q) => Math.abs(Math.round(q * 1000) - q * 1000) < 1e-6, 'At most 3 decimals'),
  reason: z.string().trim().min(3, 'Give a reason').max(500),
  reference: text(100),
});

const listSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  q: z.string().trim().max(100).optional(),
  category: z.string().trim().max(80).optional(),
  supplierId: z.uuid().optional(),
  lowStock: qbool.optional(),
  includeInactive: qbool.optional(),
});
const pageSchema = z.object({ page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(25) });

const purchaseSchema = z.object({
  supplierId: z.uuid('Choose a supplier'),
  supplierRef: text(100), notes: text(2000),
  items: z.array(z.object({ inventoryItemId: z.uuid(), quantity: qtySchema, unitCost: money })).min(1, 'Add at least one item').max(200),
});
const receiveSchema = z.object({
  items: z.array(z.object({ purchaseItemId: z.uuid(), quantity: qtySchema })).min(1, 'Enter what was received'),
  updateCost: z.boolean().optional().default(true),
});
const purchaseListSchema = pageSchema.extend({ status: z.string().max(100).optional(), supplierId: z.uuid().optional(), q: z.string().trim().max(100).optional() });

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stock: StockService,
    private readonly audit: AuditService,
    private readonly numbering: NumberingService,
  ) {}

  // ── Suppliers ──
  listSuppliers(user: RequestUser, includeInactive = false) {
    return this.prisma.supplier.findMany({
      where: { businessId: user.businessId, ...(includeInactive ? {} : { isActive: true }) },
      orderBy: { name: 'asc' },
      include: { _count: { select: { items: true, purchases: true } } },
    });
  }

  async createSupplier(user: RequestUser, input: SupplierInput) {
    const s = await this.prisma.supplier.create({ data: { businessId: user.businessId, ...input } });
    await this.audit.log(user, { action: 'supplier.create', entityType: 'Supplier', entityId: s.id, after: s });
    return s;
  }

  async updateSupplier(user: RequestUser, id: string, input: SupplierInput) {
    const before = await this.prisma.supplier.findFirst({ where: { id, businessId: user.businessId } });
    if (!before) throw notFound('Supplier');
    const s = await this.prisma.supplier.update({ where: { id }, data: input });
    await this.audit.log(user, { action: 'supplier.update', entityType: 'Supplier', entityId: id, before, after: s });
    return s;
  }

  // ── Items ──
  private async checkSupplier(businessId: string, supplierId?: string | null) {
    if (!supplierId) return;
    const s = await this.prisma.supplier.findFirst({ where: { id: supplierId, businessId } });
    if (!s) throw validationError({ supplierId: 'Supplier not found' });
  }

  async list(user: RequestUser, q: z.infer<typeof listSchema>) {
    const where: Prisma.InventoryItemWhereInput = {
      businessId: user.businessId,
      ...(q.includeInactive ? {} : { isActive: true }),
      ...(q.category ? { category: q.category } : {}),
      ...(q.supplierId ? { supplierId: q.supplierId } : {}),
      ...(q.lowStock ? { minimumStock: { gt: 0 }, currentStock: { lte: this.prisma.inventoryItem.fields.minimumStock } } : {}),
      ...(q.q
        ? { OR: [
            { sku: { contains: q.q, mode: 'insensitive' } },
            { description: { contains: q.q, mode: 'insensitive' } },
            { brand: { contains: q.q, mode: 'insensitive' } },
            { compatibleEquipment: { contains: q.q, mode: 'insensitive' } },
          ] }
        : {}),
    };
    const [items, total, categories] = await Promise.all([
      this.prisma.inventoryItem.findMany({ where, include: { supplier: { select: { id: true, name: true } } }, orderBy: { description: 'asc' }, ...skipTake(q.page, q.pageSize) }),
      this.prisma.inventoryItem.count({ where }),
      this.prisma.inventoryItem.findMany({ where: { businessId: user.businessId }, distinct: ['category'], select: { category: true }, orderBy: { category: 'asc' } }),
    ]);
    const res = paged(items.map((i) => ({ ...i, currentStock: num(i.currentStock), minimumStock: num(i.minimumStock), isLow: num(i.minimumStock) > 0 && num(i.currentStock) <= num(i.minimumStock) })), total, q.page, q.pageSize);
    return { ...res, categories: categories.map((c) => c.category) };
  }

  async get(user: RequestUser, id: string) {
    const i = await this.prisma.inventoryItem.findFirst({ where: { id, businessId: user.businessId }, include: { supplier: { select: { id: true, name: true } } } });
    if (!i) throw notFound('Inventory item');
    const [issued, onOrder] = await Promise.all([
      this.prisma.jobPart.findMany({
        where: { inventoryItemId: id, returnedAt: null }, orderBy: { createdAt: 'desc' }, take: 10,
        select: { id: true, quantity: true, createdAt: true, jobCard: { select: { id: true, number: true } } },
      }),
      this.prisma.purchaseItem.findMany({ where: { inventoryItemId: id, purchase: { status: { in: ['ORDERED', 'PARTIALLY_RECEIVED'] } } }, select: { quantity: true, receivedQuantity: true } }),
    ]);
    return {
      ...i, currentStock: num(i.currentStock), minimumStock: num(i.minimumStock), isLow: num(i.minimumStock) > 0 && num(i.currentStock) <= num(i.minimumStock),
      onOrder: onOrder.reduce((a, p) => a + num(p.quantity) - num(p.receivedQuantity), 0),
      recentIssues: issued.map((p) => ({ ...p, quantity: num(p.quantity) })),
    };
  }

  async create(user: RequestUser, input: z.infer<typeof createItemSchema>) {
    await this.checkSupplier(user.businessId, input.supplierId);
    const { openingStock, ...data } = input;
    const item = await this.prisma.$transaction(async (tx) => {
      const created = await tx.inventoryItem.create({ data: { businessId: user.businessId, ...data, supplierId: data.supplierId ?? null } });
      if (openingStock > 0) await this.stock.move(tx, user, { inventoryItemId: created.id, type: 'OPENING', quantity: openingStock, unitCost: data.purchasePrice, reason: 'Opening stock' });
      await this.audit.log(user, { action: 'inventory.create', entityType: 'InventoryItem', entityId: created.id, after: { ...created, openingStock } }, tx);
      return created;
    });
    return this.get(user, item.id);
  }

  async update(user: RequestUser, id: string, input: ItemInput) {
    const before = await this.prisma.inventoryItem.findFirst({ where: { id, businessId: user.businessId } });
    if (!before) throw notFound('Inventory item');
    await this.checkSupplier(user.businessId, input.supplierId);
    // currentStock is deliberately not editable here: use an adjustment so the ledger stays complete.
    const after = await this.prisma.inventoryItem.update({ where: { id }, data: { ...input, supplierId: input.supplierId ?? null } });
    await this.audit.log(user, { action: 'inventory.update', entityType: 'InventoryItem', entityId: id, before, after });
    return this.get(user, id);
  }

  async adjust(user: RequestUser, id: string, input: z.infer<typeof adjustSchema>) {
    const item = await this.prisma.inventoryItem.findFirst({ where: { id, businessId: user.businessId } });
    if (!item) throw notFound('Inventory item');
    const signed = input.type === 'ADJUSTMENT' ? input.quantity : -Math.abs(input.quantity);
    await this.prisma.$transaction(async (tx) => {
      const t = await this.stock.move(tx, user, { inventoryItemId: id, type: input.type, quantity: signed, unitCost: item.purchasePrice, reason: input.reason, reference: input.reference });
      await this.audit.log(user, { action: 'inventory.adjust', entityType: 'InventoryItem', entityId: id, before: { currentStock: num(item.currentStock) }, after: { type: input.type, quantity: signed, balanceAfter: num(t.balanceAfter), reason: input.reason } }, tx);
    });
    return this.get(user, id);
  }

  async ledger(user: RequestUser, id: string, q: z.infer<typeof pageSchema>) {
    const where = { businessId: user.businessId, inventoryItemId: id };
    const [items, total] = await Promise.all([
      this.prisma.stockTransaction.findMany({
        where, orderBy: { createdAt: 'desc' }, ...skipTake(q.page, q.pageSize),
        include: { jobCard: { select: { id: true, number: true } }, purchase: { select: { id: true, number: true } } },
      }),
      this.prisma.stockTransaction.count({ where }),
    ]);
    const users = await this.prisma.user.findMany({ where: { id: { in: [...new Set(items.map((i) => i.createdById))] } }, select: { id: true, name: true } });
    const name = new Map(users.map((u) => [u.id, u.name]));
    return paged(items.map((t) => ({ ...t, quantity: num(t.quantity), balanceAfter: num(t.balanceAfter), createdBy: name.get(t.createdById) ?? '' })), total, q.page, q.pageSize);
  }

  // ── Purchases ──
  private purchaseInclude = {
    supplier: { select: { id: true, name: true, phone: true } },
    items: { include: { inventoryItem: { select: { id: true, sku: true, description: true, unit: true } } } },
  } satisfies Prisma.PurchaseInclude;

  private shapePurchase<T extends { items: { quantity: unknown; receivedQuantity: unknown }[] }>(p: T) {
    return { ...p, items: p.items.map((i) => ({ ...i, quantity: num(i.quantity), receivedQuantity: num(i.receivedQuantity) })) };
  }

  async listPurchases(user: RequestUser, q: z.infer<typeof purchaseListSchema>) {
    const where: Prisma.PurchaseWhereInput = {
      businessId: user.businessId,
      ...(q.status ? { status: { in: q.status.split(',') as never } } : {}),
      ...(q.supplierId ? { supplierId: q.supplierId } : {}),
      ...(q.q ? { OR: [{ number: { contains: q.q, mode: 'insensitive' } }, { supplierRef: { contains: q.q, mode: 'insensitive' } }, { supplier: { name: { contains: q.q, mode: 'insensitive' } } }] } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.purchase.findMany({ where, include: { supplier: { select: { id: true, name: true } }, _count: { select: { items: true } } }, orderBy: { orderedAt: 'desc' }, ...skipTake(q.page, q.pageSize) }),
      this.prisma.purchase.count({ where }),
    ]);
    return paged(items, total, q.page, q.pageSize);
  }

  async getPurchase(user: RequestUser, id: string) {
    const p = await this.prisma.purchase.findFirst({ where: { id, businessId: user.businessId }, include: this.purchaseInclude });
    if (!p) throw notFound('Purchase');
    return this.shapePurchase(p);
  }

  async createPurchase(user: RequestUser, input: z.infer<typeof purchaseSchema>) {
    await this.checkSupplier(user.businessId, input.supplierId);
    const ids = [...new Set(input.items.map((i) => i.inventoryItemId))];
    const n = await this.prisma.inventoryItem.count({ where: { businessId: user.businessId, id: { in: ids } } });
    if (n !== ids.length) throw validationError({ items: 'An item does not exist in inventory' });
    const total = input.items.reduce((a, i) => a + lineGross(i.quantity, i.unitCost), 0);
    const p = await this.prisma.$transaction(async (tx) => {
      const number = await this.numbering.next(user.businessId, 'PO', tx);
      const created = await tx.purchase.create({
        data: { businessId: user.businessId, number, supplierId: input.supplierId, supplierRef: input.supplierRef, notes: input.notes, total, createdById: user.id, items: { create: input.items } },
      });
      await this.audit.statusChange(user, user.businessId, 'Purchase', created.id, null, 'ORDERED', '', tx);
      await this.audit.log(user, { action: 'purchase.create', entityType: 'Purchase', entityId: created.id, after: { number, total, items: input.items } }, tx);
      return created;
    });
    return this.getPurchase(user, p.id);
  }

  async receive(user: RequestUser, id: string, input: z.infer<typeof receiveSchema>) {
    await this.prisma.$transaction(async (tx) => {
      // Lock the purchase so two people receiving at once cannot both over-receive.
      const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Purchase" WHERE id = ${id}::uuid AND "businessId" = ${user.businessId}::uuid FOR UPDATE`;
      if (!locked.length) throw notFound('Purchase');
      const p = await tx.purchase.findUniqueOrThrow({ where: { id }, include: { items: true } });
      if (!['ORDERED', 'PARTIALLY_RECEIVED'].includes(p.status)) throw conflict(`This purchase is ${p.status.toLowerCase().replace('_', ' ')}`);
      for (const r of input.items) {
        const line = p.items.find((i) => i.id === r.purchaseItemId);
        if (!line) throw validationError({ items: 'An item is not on this purchase' });
        const outstanding = num(line.quantity) - num(line.receivedQuantity);
        if (r.quantity - outstanding > 1e-9) throw validationError({ items: `Only ${outstanding} still to receive for one of the items` });
        await tx.purchaseItem.update({ where: { id: line.id }, data: { receivedQuantity: { increment: r.quantity } } });
        line.receivedQuantity = (num(line.receivedQuantity) + r.quantity) as never;
        await this.stock.move(tx, user, { inventoryItemId: line.inventoryItemId, type: 'PURCHASE_RECEIPT', quantity: r.quantity, unitCost: line.unitCost, purchaseId: id, reference: p.number });
        if (input.updateCost) await tx.inventoryItem.update({ where: { id: line.inventoryItemId }, data: { purchasePrice: line.unitCost } });
      }
      const complete = p.items.every((i) => num(i.receivedQuantity) >= num(i.quantity) - 1e-9);
      const to = complete ? 'RECEIVED' : 'PARTIALLY_RECEIVED';
      await tx.purchase.update({ where: { id }, data: { status: to, receivedAt: complete ? new Date() : null } });
      if (to !== p.status) await this.audit.statusChange(user, user.businessId, 'Purchase', id, p.status, to, '', tx);
      await this.audit.log(user, { action: 'purchase.receive', entityType: 'Purchase', entityId: id, after: { items: input.items, status: to } }, tx);
    });
    return this.getPurchase(user, id);
  }

  async cancelPurchase(user: RequestUser, id: string, reason: string) {
    const p = await this.prisma.purchase.findFirst({ where: { id, businessId: user.businessId } });
    if (!p) throw notFound('Purchase');
    if (p.status !== 'ORDERED') throw conflict('Only purchases with nothing received yet can be cancelled');
    await this.prisma.$transaction(async (tx) => {
      const r = await tx.purchase.updateMany({ where: { id, status: 'ORDERED' }, data: { status: 'CANCELLED' } });
      if (!r.count) throw conflict('This purchase was updated by someone else. Please reload.');
      await this.audit.statusChange(user, user.businessId, 'Purchase', id, 'ORDERED', 'CANCELLED', reason, tx);
    });
    return this.getPurchase(user, id);
  }
}

@StaffOnly()
@Controller()
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @RequireAnyPermission('inventory.read', 'purchases.manage')
  @Get('suppliers')
  suppliers(@CurrentUser() user: RequestUser, @Query(new ZodPipe(z.object({ includeInactive: qbool.optional() }))) q: { includeInactive?: boolean }) {
    return this.inventory.listSuppliers(user, q.includeInactive);
  }

  @RequireAnyPermission('inventory.write', 'purchases.manage')
  @Post('suppliers')
  createSupplier(@CurrentUser() user: RequestUser, @Body(new ZodPipe(supplierSchema)) body: SupplierInput) {
    return this.inventory.createSupplier(user, body);
  }

  @RequireAnyPermission('inventory.write', 'purchases.manage')
  @Patch('suppliers/:id')
  updateSupplier(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(supplierSchema)) body: SupplierInput) {
    return this.inventory.updateSupplier(user, id, body);
  }

  @RequireAnyPermission('inventory.read', 'jobs.work', 'quotations.write')
  @Get('inventory')
  list(@CurrentUser() user: RequestUser, @Query(new ZodPipe(listSchema)) q: z.infer<typeof listSchema>) {
    return this.inventory.list(user, q);
  }

  @RequirePermissions('inventory.write')
  @Post('inventory')
  create(@CurrentUser() user: RequestUser, @Body(new ZodPipe(createItemSchema)) body: z.infer<typeof createItemSchema>) {
    return this.inventory.create(user, body);
  }

  @RequireAnyPermission('inventory.read', 'jobs.work', 'quotations.write')
  @Get('inventory/:id')
  get(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.inventory.get(user, id);
  }

  @RequirePermissions('inventory.write')
  @Patch('inventory/:id')
  update(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(itemSchema)) body: ItemInput) {
    return this.inventory.update(user, id, body);
  }

  @RequirePermissions('inventory.adjust')
  @HttpCode(200)
  @Post('inventory/:id/adjust')
  adjust(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(adjustSchema)) body: z.infer<typeof adjustSchema>) {
    return this.inventory.adjust(user, id, body);
  }

  @RequirePermissions('inventory.read')
  @Get('inventory/:id/transactions')
  ledger(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodPipe(pageSchema)) q: z.infer<typeof pageSchema>) {
    return this.inventory.ledger(user, id, q);
  }

  @RequirePermissions('purchases.manage')
  @Get('purchases')
  purchases(@CurrentUser() user: RequestUser, @Query(new ZodPipe(purchaseListSchema)) q: z.infer<typeof purchaseListSchema>) {
    return this.inventory.listPurchases(user, q);
  }

  @RequirePermissions('purchases.manage')
  @Post('purchases')
  createPurchase(@CurrentUser() user: RequestUser, @Body(new ZodPipe(purchaseSchema)) body: z.infer<typeof purchaseSchema>) {
    return this.inventory.createPurchase(user, body);
  }

  @RequirePermissions('purchases.manage')
  @Get('purchases/:id')
  purchase(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.inventory.getPurchase(user, id);
  }

  @RequirePermissions('purchases.manage')
  @HttpCode(200)
  @Post('purchases/:id/receive')
  receive(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(receiveSchema)) body: z.infer<typeof receiveSchema>) {
    return this.inventory.receive(user, id, body);
  }

  @RequirePermissions('purchases.manage')
  @HttpCode(200)
  @Post('purchases/:id/cancel')
  cancel(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(z.object({ reason: z.string().trim().min(3, 'Give a reason').max(500) }))) body: { reason: string }) {
    return this.inventory.cancelPurchase(user, id, body.reason);
  }
}
