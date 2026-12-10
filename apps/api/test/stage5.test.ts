import { beforeAll, describe, expect, it } from 'vitest';
import { calculateTotals } from '@ctf/shared';
import { api, bearer, getCtx, registerCustomer, staffLogin, uniq, type Ctx } from './helpers.js';

const A = '/api/v1';
let c: Ctx;
let owner: Awaited<ReturnType<typeof staffLogin>>;
let manager: Awaited<ReturnType<typeof staffLogin>>;
let tech: Awaited<ReturnType<typeof staffLogin>>;
let accountant: Awaited<ReturnType<typeof staffLogin>>;
let customer: Awaited<ReturnType<typeof registerCustomer>>;
let service: { id: string; name: string };
let equipmentId: string;
let customerId: string;
let supplierId: string;
let itemId: string;
let jobId: string;
let invoiceId: string;

const today = () => {
  const d = new Date(Date.now() + 5 * 3600_000);
  return d.toISOString().slice(0, 10);
};
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const stockOf = async (id: string) => (await api(c.app).get(`${A}/inventory/${id}`).set(bearer(manager.token)).expect(200)).body.currentStock as number;

beforeAll(async () => {
  c = await getCtx();
  owner = await staffLogin(c, 'OWNER');
  manager = await staffLogin(c, 'MANAGER');
  accountant = await staffLogin(c, 'ACCOUNTANT');
  const u = uniq();
  const skill = await c.prisma.skill.create({ data: { businessId: c.businessId, name: `S5 skill ${u}` } });
  const cat = await c.prisma.serviceCategory.findFirstOrThrow({ where: { businessId: c.businessId, slug: 'motorbikes' } });
  service = await c.prisma.service.create({
    data: { businessId: c.businessId, categoryId: cat.id, name: `S5 service ${u}`, slug: `s5-${u}`, durationMinutes: 60, warrantyDays: 45, serviceMethods: ['WORKSHOP'], skills: { create: { skillId: skill.id } } },
  });
  await c.prisma.maintenancePlan.create({ data: { businessId: c.businessId, name: `S5 plan ${u}`, serviceId: service.id, intervalType: 'MONTHS', intervalValue: 3 } });
  tech = await staffLogin(c, 'TECHNICIAN', { technician: true, skills: [skill.name] });
  customer = await registerCustomer(c.app);
  const cats = await api(c.app).get(`${A}/public/equipment-categories`).expect(200);
  const moto = cats.body.find((x: { slug: string }) => x.slug === 'motorbikes');
  const eq = await api(c.app).post(`${A}/equipment`).set(bearer(customer.token)).send({
    categoryId: moto.id, typeId: moto.types[0].id, brand: 'Honda', model: 'Dio', serialNumber: `SN${uniq()}`, customFields: { registrationNumber: `P${uniq()}` },
  }).expect(201);
  equipmentId = eq.body.id;
  customerId = (await c.prisma.equipment.findUniqueOrThrow({ where: { id: equipmentId } })).customerId;
});

describe('inventory and purchases', () => {
  it('creates suppliers and items with an opening stock entry in the ledger', async () => {
    const s = await api(c.app).post(`${A}/suppliers`).set(bearer(manager.token)).send({ name: `Moto Parts ${uniq()}`, phone: '3301234' }).expect(201);
    supplierId = s.body.id;
    await api(c.app).post(`${A}/inventory`).set(bearer(tech.token)).send({ sku: 'X', description: 'Nope' }).expect(403);
    const sku = `BP-${uniq()}`;
    const i = await api(c.app).post(`${A}/inventory`).set(bearer(manager.token)).send({
      sku, description: 'Brake pad set', supplierId, purchasePrice: 9000, sellingPrice: 15000, minimumStock: 3, openingStock: 5,
    }).expect(201);
    itemId = i.body.id;
    expect(i.body.currentStock).toBe(5);
    await api(c.app).post(`${A}/inventory`).set(bearer(manager.token)).send({ sku, description: 'Duplicate' }).expect(409);
    const ledger = await api(c.app).get(`${A}/inventory/${itemId}/transactions`).set(bearer(manager.token)).expect(200);
    expect(ledger.body.items).toHaveLength(1);
    expect(ledger.body.items[0]).toMatchObject({ type: 'OPENING', quantity: 5, balanceAfter: 5 });
    // Technicians can look parts up.
    const found = await api(c.app).get(`${A}/inventory`).query({ q: sku }).set(bearer(tech.token)).expect(200);
    expect(found.body.items).toHaveLength(1);
  });

  it('adjusts stock with a reason and never goes negative', async () => {
    await api(c.app).post(`${A}/inventory/${itemId}/adjust`).set(bearer(manager.token)).send({ type: 'DAMAGED', quantity: 1, reason: '' }).expect(400);
    const r = await api(c.app).post(`${A}/inventory/${itemId}/adjust`).set(bearer(manager.token)).send({ type: 'DAMAGED', quantity: 2, reason: 'Cracked in storage' }).expect(200);
    expect(r.body.currentStock).toBe(3);
    expect(r.body.isLow).toBe(true);
    const low = await api(c.app).get(`${A}/inventory`).query({ lowStock: 'true', q: r.body.sku }).set(bearer(manager.token)).expect(200);
    expect(low.body.items).toHaveLength(1);
    const neg = await api(c.app).post(`${A}/inventory/${itemId}/adjust`).set(bearer(manager.token)).send({ type: 'ADJUSTMENT', quantity: -10, reason: 'Count correction' }).expect(409);
    expect(neg.body.message).toMatch(/Not enough stock/);
    await api(c.app).post(`${A}/inventory/${itemId}/adjust`).set(bearer(tech.token)).send({ type: 'ADJUSTMENT', quantity: 1, reason: 'test' }).expect(403);
    expect(await stockOf(itemId)).toBe(3);
  });

  it('orders and receives stock in parts', async () => {
    await api(c.app).post(`${A}/purchases`).set(bearer(tech.token)).send({}).expect(403);
    const p = await api(c.app).post(`${A}/purchases`).set(bearer(accountant.token)).send({ supplierId, items: [{ inventoryItemId: itemId, quantity: 10, unitCost: 8500 }] }).expect(201);
    expect(p.body.number).toMatch(/^PO-\d{4}-\d{5}$/);
    expect(p.body.total).toBe(85000);
    const line = p.body.items[0].id;
    const r1 = await api(c.app).post(`${A}/purchases/${p.body.id}/receive`).set(bearer(accountant.token)).send({ items: [{ purchaseItemId: line, quantity: 4 }] }).expect(200);
    expect(r1.body.status).toBe('PARTIALLY_RECEIVED');
    expect(await stockOf(itemId)).toBe(7);
    await api(c.app).post(`${A}/purchases/${p.body.id}/receive`).set(bearer(accountant.token)).send({ items: [{ purchaseItemId: line, quantity: 7 }] }).expect(400);
    const r2 = await api(c.app).post(`${A}/purchases/${p.body.id}/receive`).set(bearer(accountant.token)).send({ items: [{ purchaseItemId: line, quantity: 6 }] }).expect(200);
    expect(r2.body.status).toBe('RECEIVED');
    expect(await stockOf(itemId)).toBe(13);
    await api(c.app).post(`${A}/purchases/${p.body.id}/cancel`).set(bearer(accountant.token)).send({ reason: 'Wrong order' }).expect(409);
    const item = await api(c.app).get(`${A}/inventory/${itemId}`).set(bearer(manager.token)).expect(200);
    expect(item.body.purchasePrice).toBe(8500);
  });
});

describe('job parts, invoices and payments', () => {
  let quoteItemId: string;

  it('issues parts to a job from stock and returns them', async () => {
    const j = await api(c.app).post(`${A}/jobs`).set(bearer(manager.token)).send({ customerId, equipmentId, serviceId: service.id, technicianIds: [tech.technicianId], meterReadingIn: 12000 }).expect(201);
    jobId = j.body.id;
    for (const to of ['AWAITING_INSPECTION', 'INSPECTION_IN_PROGRESS']) await api(c.app).post(`${A}/jobs/${jobId}/status`).set(bearer(manager.token)).send({ to }).expect(200);
    const q = await api(c.app).post(`${A}/jobs/${jobId}/quotations`).set(bearer(manager.token)).send({
      items: [{ kind: 'LABOUR', description: 'Brake service', quantity: 1, unitPrice: 30000 }, { kind: 'PART', inventoryItemId: itemId, description: 'Brake pad set', quantity: 2, unitPrice: 15000 }],
    }).expect(201);
    quoteItemId = q.body.items.find((i: { kind: string }) => i.kind === 'PART').id;
    await api(c.app).post(`${A}/quotations/${q.body.id}/send`).set(bearer(manager.token)).expect(200);
    await api(c.app).post(`${A}/portal/quotations/${q.body.id}/respond`).set(bearer(customer.token)).send({ response: 'APPROVE' }).expect(200);
    await api(c.app).post(`${A}/jobs/${jobId}/status`).set(bearer(tech.token)).send({ to: 'REPAIR_IN_PROGRESS' }).expect(200);

    // Technicians cannot set prices; price comes from the approved quotation line.
    await api(c.app).post(`${A}/jobs/${jobId}/parts`).set(bearer(tech.token)).send({ inventoryItemId: itemId, quantity: 2, unitPrice: 1 }).expect(403);
    const p1 = await api(c.app).post(`${A}/jobs/${jobId}/parts`).set(bearer(tech.token)).send({ inventoryItemId: itemId, quantity: 2, quotationItemId: quoteItemId }).expect(201);
    expect(p1.body.unitPrice).toBe(15000);
    expect(await stockOf(itemId)).toBe(11);
    const tooMany = await api(c.app).post(`${A}/jobs/${jobId}/parts`).set(bearer(tech.token)).send({ inventoryItemId: itemId, quantity: 50 }).expect(409);
    expect(tooMany.body.message).toMatch(/Not enough stock/);
    // An extra part not on the quotation, then returned unused.
    const p2 = await api(c.app).post(`${A}/jobs/${jobId}/parts`).set(bearer(tech.token)).send({ inventoryItemId: itemId, quantity: 1 }).expect(201);
    expect(await stockOf(itemId)).toBe(10);
    await api(c.app).post(`${A}/job-parts/${p2.body.id}/return`).set(bearer(tech.token)).send({ reason: 'Not needed' }).expect(200);
    await api(c.app).post(`${A}/job-parts/${p2.body.id}/return`).set(bearer(tech.token)).send({}).expect(409);
    expect(await stockOf(itemId)).toBe(11);
    // A bought-in, chargeable part with no stock item.
    await api(c.app).post(`${A}/jobs/${jobId}/parts`).set(bearer(manager.token)).send({ description: 'Brake cable (bought in)', quantity: 1, unitPrice: 4500 }).expect(201);
    const ledger = await api(c.app).get(`${A}/inventory/${itemId}/transactions`).set(bearer(manager.token)).expect(200);
    expect(ledger.body.items.slice(0, 3).map((t: { type: string }) => t.type)).toEqual(['RETURN_FROM_JOB', 'ISSUE_TO_JOB', 'ISSUE_TO_JOB']);
  });

  it('builds the invoice from the approved quotation plus extra parts, with server totals', async () => {
    await api(c.app).post(`${A}/jobs/${jobId}/invoice`).set(bearer(tech.token)).expect(403);
    const inv = await api(c.app).post(`${A}/jobs/${jobId}/invoice`).set(bearer(manager.token)).expect(201);
    invoiceId = inv.body.id;
    expect(inv.body.status).toBe('DRAFT');
    expect(inv.body.number).toBeNull();
    expect(inv.body.items.map((i: { description: string }) => i.description)).toEqual(['Brake service', 'Brake pad set', 'Brake cable (bought in)']);
    const b = await c.prisma.business.findUniqueOrThrow({ where: { id: c.businessId } });
    const expected = calculateTotals({
      lines: [{ kind: 'LABOUR', quantity: 1, unitPrice: 30000 }, { kind: 'PART', quantity: 2, unitPrice: 15000 }, { kind: 'PART', quantity: 1, unitPrice: 4500 }],
      discount: 0, taxRateBps: b.taxEnabled ? b.taxRateBps : 0, pricesIncludeTax: b.pricesIncludeTax,
    });
    expect(inv.body.total).toBe(expected.total);
    expect(inv.body.balance).toBe(expected.total);
    await api(c.app).post(`${A}/jobs/${jobId}/invoice`).set(bearer(manager.token)).expect(409);
    // Customers do not see drafts.
    await api(c.app).get(`${A}/portal/invoices/${invoiceId}`).set(bearer(customer.token)).expect(404);
  });

  it('takes an advance, issues, blocks overpayment and marks paid', async () => {
    await api(c.app).post(`${A}/invoices/${invoiceId}/payments`).set(bearer(manager.token)).send({ amount: 10000, method: 'BITCOIN' }).expect(400);
    const adv = await api(c.app).post(`${A}/invoices/${invoiceId}/payments`).set(bearer(manager.token)).send({ amount: 10000, method: 'CASH' }).expect(201);
    expect(adv.body.receiptNumber).toMatch(/^RCPT-\d{4}-\d{5}$/);
    expect(adv.body.isAdvance).toBe(true);
    const issued = await api(c.app).post(`${A}/invoices/${invoiceId}/issue`).set(bearer(manager.token)).expect(200);
    expect(issued.body.number).toMatch(/^INV-\d{4}-\d{5}$/);
    expect(issued.body.paymentStatus).toBe('PARTIALLY_PAID');
    expect(issued.body.dueAt.slice(0, 10)).toBe(addDays(today(), 7));
    await api(c.app).post(`${A}/invoices/${invoiceId}/issue`).set(bearer(manager.token)).expect(409);
    await api(c.app).put(`${A}/invoices/${invoiceId}`).set(bearer(manager.token)).send({ items: [] }).expect(409);
    // Parts are frozen once invoiced.
    await api(c.app).post(`${A}/jobs/${jobId}/parts`).set(bearer(manager.token)).send({ description: 'Late add', quantity: 1, unitPrice: 100 }).expect(409);
    const over = await api(c.app).post(`${A}/invoices/${invoiceId}/payments`).set(bearer(manager.token)).send({ amount: issued.body.balance + 1, method: 'CASH' }).expect(400);
    expect(over.body.fieldErrors.amount).toMatch(/balance/);
    await api(c.app).post(`${A}/invoices/${invoiceId}/payments`).set(bearer(manager.token)).send({ amount: issued.body.balance, method: 'BANK_TRANSFER', reference: 'BML 123' }).expect(201);
    const paid = await api(c.app).get(`${A}/invoices/${invoiceId}`).set(bearer(manager.token)).expect(200);
    expect(paid.body.paymentStatus).toBe('PAID');
    expect(paid.body.balance).toBe(0);
    const portal = await api(c.app).get(`${A}/portal/invoices`).set(bearer(customer.token)).expect(200);
    expect(portal.body.items.map((i: { id: string }) => i.id)).toContain(invoiceId);
    const n = await c.prisma.notification.count({ where: { event: 'payment.received', customerId } });
    expect(n).toBeGreaterThanOrEqual(2);
  });

  it('records refunds and reversals with the right permissions', async () => {
    const inv = await api(c.app).get(`${A}/invoices/${invoiceId}`).set(bearer(manager.token)).expect(200);
    const advance = inv.body.payments[0];
    await api(c.app).post(`${A}/invoices/${invoiceId}/refunds`).set(bearer(manager.token)).send({ amount: 1000, method: 'CASH', reason: 'Goodwill' }).expect(403);
    await api(c.app).post(`${A}/invoices/${invoiceId}/refunds`).set(bearer(owner.token)).send({ amount: 999999999, method: 'CASH', reason: 'Too much' }).expect(400);
    const r = await api(c.app).post(`${A}/invoices/${invoiceId}/refunds`).set(bearer(owner.token)).send({ amount: 1000, method: 'CASH', reason: 'Goodwill', paymentId: advance.id }).expect(201);
    expect(r.body.paymentStatus).toBe('PARTIALLY_PAID');
    expect(r.body.balance).toBe(1000);
    const rev = await api(c.app).post(`${A}/payments/${advance.id}/reverse`).set(bearer(owner.token)).send({ reason: 'Entered twice' }).expect(409);
    expect(rev.body.message).toMatch(/refund/);
    await api(c.app).post(`${A}/invoices/${invoiceId}/void`).set(bearer(manager.token)).send({ reason: 'Wrong' }).expect(403);
    const v = await api(c.app).post(`${A}/invoices/${invoiceId}/void`).set(bearer(owner.token)).send({ reason: 'Wrong customer' }).expect(409);
    expect(v.body.message).toMatch(/Refund or reverse/);
    const audit = await c.prisma.auditLog.count({ where: { entityId: invoiceId, action: { startsWith: 'invoice.' } } });
    expect(audit).toBeGreaterThanOrEqual(2);
  });

  it('reverses a payment and voids an unpaid manual invoice', async () => {
    const m = await api(c.app).post(`${A}/invoices`).set(bearer(accountant.token)).send({ customerId, items: [{ kind: 'OTHER', description: 'Callout fee', quantity: 1, unitPrice: 20000 }] }).expect(201);
    await api(c.app).post(`${A}/invoices/${m.body.id}/issue`).set(bearer(accountant.token)).expect(200);
    const p = await api(c.app).post(`${A}/invoices/${m.body.id}/payments`).set(bearer(accountant.token)).send({ amount: 5000, method: 'CASH' }).expect(201);
    const rev = await api(c.app).post(`${A}/payments/${p.body.id}/reverse`).set(bearer(accountant.token)).send({ reason: 'Wrong invoice' }).expect(200);
    expect(rev.body.paymentStatus).toBe('UNPAID');
    expect(rev.body.payments[0].status).toBe('REVERSED');
    const v = await api(c.app).post(`${A}/invoices/${m.body.id}/void`).set(bearer(accountant.token)).send({ reason: 'Duplicate' }).expect(200);
    expect(v.body.status).toBe('VOID');
    expect(v.body.paymentStatus).toBe('CANCELLED');
    await api(c.app).post(`${A}/invoices/${m.body.id}/payments`).set(bearer(accountant.token)).send({ amount: 100, method: 'CASH' }).expect(409);
  });
});

describe('warranties and maintenance', () => {
  it('creates warranties and a maintenance schedule when the job is delivered', async () => {
    await api(c.app).patch(`${A}/jobs/${jobId}/sections/execution`).set(bearer(tech.token)).send({ workPerformed: 'Replaced brake pads and cable' }).expect(200);
    await api(c.app).post(`${A}/jobs/${jobId}/status`).set(bearer(tech.token)).send({ to: 'TESTING' }).expect(200);
    await api(c.app).patch(`${A}/jobs/${jobId}/sections/testing`).set(bearer(tech.token)).send({ testResults: 'Brakes OK' }).expect(200);
    await api(c.app).post(`${A}/jobs/${jobId}/status`).set(bearer(tech.token)).send({ to: 'QUALITY_CHECK' }).expect(200);
    await api(c.app).post(`${A}/jobs/${jobId}/status`).set(bearer(manager.token)).send({ to: 'READY_FOR_COLLECTION' }).expect(200);
    const d = await api(c.app).post(`${A}/jobs/${jobId}/status`).set(bearer(manager.token)).send({ to: 'DELIVERED', handoverTo: 'Owner' }).expect(200);
    const types = d.body.warranties.map((w: { type: string }) => w.type).sort();
    expect(types).toEqual(['LABOUR', 'PART']);
    const labour = d.body.warranties.find((w: { type: string }) => w.type === 'LABOUR');
    expect(labour.endsOn.slice(0, 10)).toBe(addDays(today(), 45));
    const eq = await c.prisma.equipment.findUniqueOrThrow({ where: { id: equipmentId } });
    expect(eq.meterReading).toBe(12000);
    const s = await api(c.app).get(`${A}/maintenance/schedules`).query({ equipmentId }).set(bearer(manager.token)).expect(200);
    // Registration already applied the category's default plans; delivery adds the plan for this service.
    const mine = s.body.items.filter((x: { serviceId: string }) => x.serviceId === service.id);
    expect(mine).toHaveLength(1);
    expect(mine[0].lastServiceOn.slice(0, 10)).toBe(today());
    expect(mine[0].nextDueOn).toBeTruthy();
    const ws = await api(c.app).get(`${A}/portal/warranties`).set(bearer(customer.token)).expect(200);
    expect(ws.body.items).toHaveLength(2);
    const maint = await api(c.app).get(`${A}/portal/maintenance`).set(bearer(customer.token)).expect(200);
    expect(maint.body.items.map((x: { serviceId: string }) => x.serviceId)).toContain(service.id);
  });

  it('sends maintenance and warranty-expiry reminders once', async () => {
    const s = await api(c.app).get(`${A}/maintenance/schedules`).query({ equipmentId }).set(bearer(manager.token)).expect(200);
    const sched = s.body.items.find((x: { serviceId: string }) => x.serviceId === service.id);
    await api(c.app).patch(`${A}/maintenance/schedules/${sched.id}`).set(bearer(manager.token)).send({ nextDueOn: addDays(today(), 2) }).expect(200);
    await api(c.app).post(`${A}/jobs/${jobId}/warranties`).set(bearer(manager.token)).send({ type: 'PACKAGE', startsOn: addDays(today(), -30), endsOn: addDays(today(), 5), coveredComponents: 'Brake system package' }).expect(201);
    const r1 = await api(c.app).post(`${A}/maintenance/run-reminders`).set(bearer(manager.token)).expect(200);
    expect(r1.body.maintenanceReminders).toBeGreaterThanOrEqual(1);
    expect(r1.body.warrantyReminders).toBeGreaterThanOrEqual(1);
    const n1 = await c.prisma.notification.count({ where: { customerId, event: { in: ['maintenance.due', 'warranty.expiring'] } } });
    await api(c.app).post(`${A}/maintenance/run-reminders`).set(bearer(manager.token)).expect(200);
    const n2 = await c.prisma.notification.count({ where: { customerId, event: { in: ['maintenance.due', 'warranty.expiring'] } } });
    expect(n2).toBe(n1);
    await api(c.app).post(`${A}/maintenance/run-reminders`).set(bearer(tech.token)).expect(403);
  });

  it('flags a new request as a possible warranty claim and lets staff decide', async () => {
    await api(c.app).post(`${A}/service-requests`).set(bearer(customer.token)).send({
      equipmentId, serviceId: service.id, problemDescription: 'Brakes squeal again after repair', serviceMethod: 'WORKSHOP',
    }).expect(201);
    const claims = await api(c.app).get(`${A}/warranty-claims`).query({ status: 'FLAGGED' }).set(bearer(manager.token)).expect(200);
    const claim = claims.body.find((x: { warranty: { jobCard: { id: string } } }) => x.warranty.jobCard.id === jobId);
    expect(claim).toBeTruthy();
    await api(c.app).post(`${A}/warranty-claims/${claim.id}/review`).set(bearer(manager.token)).send({ status: 'APPROVED' }).expect(400);
    const ok = await api(c.app).post(`${A}/warranty-claims/${claim.id}/review`).set(bearer(manager.token)).send({ status: 'APPROVED', notes: 'Same pads failed within warranty' }).expect(200);
    expect(ok.body.status).toBe('APPROVED');
    await api(c.app).post(`${A}/warranty-claims/${claim.id}/review`).set(bearer(manager.token)).send({ status: 'REJECTED', notes: 'changed mind' }).expect(409);
  });
});
