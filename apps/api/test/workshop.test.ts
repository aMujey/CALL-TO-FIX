import { beforeAll, describe, expect, it } from 'vitest';
import { calculateTotals } from '@ctf/shared';
import { api, bearer, getCtx, registerCustomer, staffLogin, uniq, uniqMobile, type Ctx } from './helpers.js';

let c: Ctx;
let customer: Awaited<ReturnType<typeof registerCustomer>>;
let manager: Awaited<ReturnType<typeof staffLogin>>;
let tech: Awaited<ReturnType<typeof staffLogin>>;
let otherTech: Awaited<ReturnType<typeof staffLogin>>;
let service: { id: string };
let equipmentId: string;

const today = () => new Date().toISOString().slice(0, 10);
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const A = '/api/v1';

beforeAll(async () => {
  c = await getCtx();
  customer = await registerCustomer(c.app);
  manager = await staffLogin(c, 'MANAGER');
  const u = uniq();
  const skill = await c.prisma.skill.create({ data: { businessId: c.businessId, name: `WS skill ${u}` } });
  const cat = await c.prisma.serviceCategory.findFirstOrThrow({ where: { businessId: c.businessId, slug: 'motorbikes' } });
  service = await c.prisma.service.create({
    data: { businessId: c.businessId, categoryId: cat.id, name: `WS service ${u}`, slug: `ws-${u}`, durationMinutes: 60, bookingMethod: 'CONFIRMATION_REQUIRED', serviceMethods: ['WORKSHOP'], skills: { create: { skillId: skill.id } } },
  });
  tech = await staffLogin(c, 'TECHNICIAN', { technician: true, skills: [skill.name] });
  otherTech = await staffLogin(c, 'TECHNICIAN', { technician: true, skills: [skill.name] });
  const cats = await api(c.app).get(`${A}/public/equipment-categories`).expect(200);
  const moto = cats.body.find((x: { slug: string }) => x.slug === 'motorbikes');
  const eq = await api(c.app).post(`${A}/equipment`).set(bearer(customer.token)).send({
    categoryId: moto.id, typeId: moto.types[0].id, brand: 'Yamaha', model: 'Ray ZR', serialNumber: `SN${uniq()}`,
    customFields: { registrationNumber: `P${uniq()}`, mileage: '8000' },
  }).expect(201);
  equipmentId = eq.body.id;
});

/** Next working day (Sat–Thu, not a holiday) at 10:00 Maldives time; each call moves a day further on. */
let dayOffset = 1;
async function freeSlot() {
  for (;;) {
    const d = addDays(today(), dayOffset++);
    const wd = new Date(`${d}T00:00:00Z`).getUTCDay();
    const hours = await c.prisma.workingHours.findFirst({ where: { businessId: c.businessId, weekday: wd } });
    const holiday = await c.prisma.holiday.findFirst({ where: { businessId: c.businessId, date: new Date(`${d}T00:00:00Z`) } });
    if (hours && !hours.isClosed && !holiday) return `${d}T10:00:00+05:00`;
  }
}

describe('customers (workshop)', () => {
  it('creates walk-in customers and blocks duplicate mobiles', async () => {
    const rec = await staffLogin(c, 'RECEPTIONIST');
    const mobile = uniqMobile();
    const r = await api(c.app).post(`${A}/customers`).set(bearer(rec.token)).send({ name: 'Walk In Person', mobile, island: 'Hulhumalé' }).expect(201);
    expect(r.body.code).toMatch(/^CUS-\d{5}$/);
    await api(c.app).post(`${A}/customers`).set(bearer(rec.token)).send({ name: 'Someone Else', mobile }).expect(409);
    const list = await api(c.app).get(`${A}/customers`).query({ q: mobile }).set(bearer(rec.token)).expect(200);
    expect(list.body.items).toHaveLength(1);
    await api(c.app).get(`${A}/customers`).set(bearer(tech.token)).expect(403);
    await api(c.app).get(`${A}/customers`).set(bearer(customer.token)).expect(403);
  });
});

describe('full repair workflow', () => {
  let requestId: string;
  let jobId: string;
  let quoteId: string;

  it('workshop proposes a time and the customer accepts it', async () => {
    const r = await api(c.app).post(`${A}/service-requests`).set(bearer(customer.token)).send({
      equipmentId, serviceId: service.id, problemDescription: 'Brakes squeal and engine stalls', serviceMethod: 'WORKSHOP',
    }).expect(201);
    requestId = r.body.id;
    await api(c.app).post(`${A}/service-requests/${requestId}/review`).set(bearer(tech.token)).send({}).expect(403);
    const reviewed = await api(c.app).post(`${A}/service-requests/${requestId}/review`).set(bearer(manager.token)).send({}).expect(200);
    expect(reviewed.body.status).toBe('UNDER_REVIEW');
    const startsAt = await freeSlot();
    const p = await api(c.app).post(`${A}/service-requests/${requestId}/propose`).set(bearer(manager.token)).send({ startsAt, technicianId: tech.technicianId }).expect(200);
    expect(p.body.status).toBe('APPOINTMENT_PROPOSED');
    const appt = p.body.appointments.find((a: { status: string }) => a.status === 'PROPOSED');
    const ok = await api(c.app).post(`${A}/appointments/${appt.id}/respond`).set(bearer(customer.token)).send({ accept: true }).expect(200);
    expect(ok.body.status).toBe('APPOINTMENT_CONFIRMED');
  });

  it('converts the request into a job card assigned to the technician', async () => {
    const j = await api(c.app).post(`${A}/jobs`).set(bearer(manager.token)).send({ serviceRequestId: requestId, receivingCondition: 'Scratches on left panel', meterReadingIn: 8100 }).expect(201);
    jobId = j.body.id;
    expect(j.body.number).toMatch(/^JC-\d{4}-\d{5}$/);
    expect(j.body.status).toBe('EQUIPMENT_RECEIVED');
    expect(j.body.assignments[0].technician.id).toBe(tech.technicianId);
    await api(c.app).post(`${A}/jobs`).set(bearer(manager.token)).send({ serviceRequestId: requestId }).expect(409);
    const sr = await api(c.app).get(`${A}/service-requests/${requestId}`).set(bearer(manager.token)).expect(200);
    expect(sr.body.status).toBe('CONVERTED');
    expect(sr.body.appointments.some((a: { status: string }) => a.status === 'CHECKED_IN')).toBe(true);
  });

  it('shows jobs only to assigned technicians', async () => {
    const mine = await api(c.app).get(`${A}/jobs`).set(bearer(tech.token)).expect(200);
    expect(mine.body.items.map((j: { id: string }) => j.id)).toContain(jobId);
    const theirs = await api(c.app).get(`${A}/jobs`).set(bearer(otherTech.token)).expect(200);
    expect(theirs.body.items.map((j: { id: string }) => j.id)).not.toContain(jobId);
    await api(c.app).get(`${A}/jobs/${jobId}`).set(bearer(otherTech.token)).expect(404);
    await api(c.app).post(`${A}/jobs/${jobId}/notes`).set(bearer(otherTech.token)).send({ message: 'hi' }).expect(404);
    const acc = await api(c.app).post(`${A}/jobs/${jobId}/accept`).set(bearer(tech.token)).expect(200);
    expect(acc.body.assignments[0].acceptedAt).toBeTruthy();
  });

  it('runs the inspection checklist and requires the mandatory fields', async () => {
    const i = await api(c.app).post(`${A}/jobs/${jobId}/inspections`).set(bearer(tech.token)).send({}).expect(200);
    expect(i.body.results.length).toBeGreaterThan(0);
    const job = await api(c.app).get(`${A}/jobs/${jobId}`).set(bearer(tech.token)).expect(200);
    expect(job.body.status).toBe('INSPECTION_IN_PROGRESS');
    // Bad value for a pass/fail item.
    const pf = i.body.results.find((r: { responseType: string }) => r.responseType === 'PASS_FAIL' || r.responseType === 'NORMAL_ABNORMAL');
    if (pf) await api(c.app).put(`${A}/inspections/${i.body.id}`).set(bearer(tech.token)).send({ results: [{ id: pf.id, value: 'MAYBE' }] }).expect(400);
    const noSummary = await api(c.app).post(`${A}/inspections/${i.body.id}/complete`).set(bearer(tech.token)).send({}).expect(400);
    expect(noSummary.body.fieldErrors.summary).toBeDefined();
    const results = i.body.results.map((r: { id: string; responseType: string }) => ({
      id: r.id,
      ...(r.responseType === 'NUMBER' ? { numericValue: 3.5 } : { value: r.responseType === 'PASS_FAIL' ? 'PASS' : r.responseType === 'NORMAL_ABNORMAL' ? 'NORMAL' : 'ok' }),
    }));
    const done = await api(c.app).post(`${A}/inspections/${i.body.id}/complete`).set(bearer(tech.token)).send({ summary: 'Brake pads worn, spark plug fouled', results }).expect(200);
    expect(done.body.completedAt).toBeTruthy();
    const after = await api(c.app).get(`${A}/jobs/${jobId}`).set(bearer(tech.token)).expect(200);
    expect(after.body.status).toBe('AWAITING_QUOTATION');
    await api(c.app).put(`${A}/inspections/${i.body.id}`).set(bearer(tech.token)).send({ summary: 'late edit' }).expect(409);
  });

  it('builds a quotation with server-side totals', async () => {
    const items = [
      { kind: 'LABOUR', description: 'Brake service', quantity: 1.5, unitPrice: 25000 },
      { kind: 'PART', description: 'Brake pads (pair)', quantity: 2, unitPrice: 12550, discount: 100 },
      { kind: 'CONSUMABLE', description: 'Spark plug', quantity: 1, unitPrice: 8000 },
    ];
    await api(c.app).post(`${A}/jobs/${jobId}/quotations`).set(bearer(tech.token)).send({ items }).expect(403);
    const q = await api(c.app).post(`${A}/jobs/${jobId}/quotations`).set(bearer(manager.token)).send({ items, discount: 500 }).expect(201);
    quoteId = q.body.id;
    const b = await c.prisma.business.findUniqueOrThrow({ where: { id: c.businessId } });
    const expected = calculateTotals({ lines: items.map((i) => ({ ...i, kind: i.kind as 'LABOUR' })), discount: 500, taxRateBps: b.taxEnabled ? b.taxRateBps : 0, pricesIncludeTax: b.pricesIncludeTax });
    expect(q.body.total).toBe(expected.total);
    expect(q.body.taxTotal).toBe(expected.taxTotal);
    expect(q.body.labourTotal).toBe(37500);
    expect(q.body.number).toMatch(/^QT-\d{4}-\d{5}$/);
    expect(q.body.findings).toContain('Brake pads worn');
    // Customers never see drafts.
    await api(c.app).get(`${A}/portal/quotations/${quoteId}`).set(bearer(customer.token)).expect(404);
    await api(c.app).post(`${A}/jobs/${jobId}/quotations`).set(bearer(manager.token)).send({ items }).expect(409);
  });

  it('blocks repair until the customer approves, and keeps revisions', async () => {
    const sent = await api(c.app).post(`${A}/quotations/${quoteId}/send`).set(bearer(manager.token)).expect(200);
    expect(sent.body.status).toBe('SENT');
    expect(sent.body.validUntil).toBeTruthy();
    let job = await api(c.app).get(`${A}/jobs/${jobId}`).set(bearer(tech.token)).expect(200);
    expect(job.body.status).toBe('AWAITING_CUSTOMER_APPROVAL');
    const blocked = await api(c.app).post(`${A}/jobs/${jobId}/status`).set(bearer(tech.token)).send({ to: 'REPAIR_IN_PROGRESS' }).expect(409);
    expect(blocked.body.message).toMatch(/approved the quotation/);

    await api(c.app).post(`${A}/portal/quotations/${quoteId}/respond`).set(bearer(customer.token)).send({ response: 'CLARIFY' }).expect(400);
    const cl = await api(c.app).post(`${A}/portal/quotations/${quoteId}/respond`).set(bearer(customer.token)).send({ response: 'CLARIFY', remarks: 'Can you use cheaper pads?' }).expect(200);
    expect(cl.body.status).toBe('CLARIFICATION_REQUESTED');
    const v2 = await api(c.app).post(`${A}/quotations/${quoteId}/revise`).set(bearer(manager.token)).expect(200);
    expect(v2.body.version).toBe(2);
    expect(v2.body.status).toBe('DRAFT');
    expect(v2.body.number).toBe(sent.body.number);
    expect(v2.body.versions.map((v: { status: string }) => v.status)).toEqual(['DRAFT', 'SUPERSEDED']);
    const upd = await api(c.app).put(`${A}/quotations/${v2.body.id}`).set(bearer(manager.token)).send({
      items: [{ kind: 'LABOUR', description: 'Brake service', quantity: 1.5, unitPrice: 25000 }, { kind: 'PART', description: 'Economy brake pads', quantity: 2, unitPrice: 9000 }],
    }).expect(200);
    expect(upd.body.total).toBeLessThan(sent.body.total);
    await api(c.app).put(`${A}/quotations/${quoteId}`).set(bearer(manager.token)).send({ items: [] }).expect(409);
    await api(c.app).post(`${A}/quotations/${v2.body.id}/send`).set(bearer(manager.token)).expect(200);
    const other = await registerCustomer(c.app);
    await api(c.app).post(`${A}/portal/quotations/${v2.body.id}/respond`).set(bearer(other.token)).send({ response: 'APPROVE' }).expect(404);
    const ap = await api(c.app).post(`${A}/portal/quotations/${v2.body.id}/respond`).set(bearer(customer.token)).send({ response: 'APPROVE' }).expect(200);
    expect(ap.body.status).toBe('APPROVED');
    await api(c.app).post(`${A}/portal/quotations/${v2.body.id}/respond`).set(bearer(customer.token)).send({ response: 'REJECT' }).expect(409);
    job = await api(c.app).post(`${A}/jobs/${jobId}/status`).set(bearer(tech.token)).send({ to: 'REPAIR_IN_PROGRESS' }).expect(200);
    expect(job.body.status).toBe('REPAIR_IN_PROGRESS');
    expect(job.body.workStartedAt).toBeTruthy();
  });

  it('enforces work records, quality approval and handover', async () => {
    const r1 = await api(c.app).post(`${A}/jobs/${jobId}/status`).set(bearer(tech.token)).send({ to: 'TESTING' }).expect(400);
    expect(r1.body.fieldErrors.workPerformed).toBeDefined();
    await api(c.app).patch(`${A}/jobs/${jobId}/sections/execution`).set(bearer(tech.token)).send({ workPerformed: 'Replaced pads, new plug', technicianRemarks: 'Customer rides hard' }).expect(200);
    await api(c.app).patch(`${A}/jobs/${jobId}/sections/general`).set(bearer(tech.token)).send({ priority: 'HIGH' }).expect(403);
    await api(c.app).post(`${A}/jobs/${jobId}/status`).set(bearer(tech.token)).send({ to: 'TESTING' }).expect(200);
    const r2 = await api(c.app).post(`${A}/jobs/${jobId}/status`).set(bearer(tech.token)).send({ to: 'QUALITY_CHECK' }).expect(400);
    expect(r2.body.fieldErrors.testResults).toBeDefined();
    await api(c.app).patch(`${A}/jobs/${jobId}/sections/testing`).set(bearer(tech.token)).send({ testResults: 'Road test 5 km OK' }).expect(200);
    await api(c.app).post(`${A}/jobs/${jobId}/status`).set(bearer(tech.token)).send({ to: 'QUALITY_CHECK' }).expect(200);
    await api(c.app).post(`${A}/jobs/${jobId}/status`).set(bearer(tech.token)).send({ to: 'READY_FOR_COLLECTION' }).expect(403);
    const ready = await api(c.app).post(`${A}/jobs/${jobId}/status`).set(bearer(manager.token)).send({ to: 'READY_FOR_COLLECTION', note: 'Checked brakes' }).expect(200);
    expect(ready.body.qualityApprovedAt).toBeTruthy();
    const h = await api(c.app).post(`${A}/jobs/${jobId}/status`).set(bearer(manager.token)).send({ to: 'DELIVERED' }).expect(400);
    expect(h.body.fieldErrors.handoverTo).toBeDefined();
    const d = await api(c.app).post(`${A}/jobs/${jobId}/status`).set(bearer(manager.token)).send({ to: 'DELIVERED', handoverTo: 'Owner in person' }).expect(200);
    expect(d.body.status).toBe('DELIVERED');
    const appts = await c.prisma.appointment.findMany({ where: { serviceRequestId: requestId } });
    expect(appts.some((a) => a.status === 'COMPLETED')).toBe(true);
    await api(c.app).post(`${A}/jobs/${jobId}/status`).set(bearer(manager.token)).send({ to: 'REPAIR_IN_PROGRESS' }).expect(409);
  });

  it('shows the customer a timeline without internal remarks', async () => {
    const j = await api(c.app).get(`${A}/portal/jobs/${jobId}`).set(bearer(customer.token)).expect(200);
    expect(j.body.technicianRemarks).toBeUndefined();
    expect(j.body.activities.every((a: { isPublic: boolean }) => a.isPublic)).toBe(true);
    expect(j.body.quotations.every((q: { status: string }) => q.status !== 'DRAFT')).toBe(true);
    const other = await registerCustomer(c.app);
    await api(c.app).get(`${A}/portal/jobs/${jobId}`).set(bearer(other.token)).expect(404);
    const inbox = await api(c.app).get(`${A}/notifications`).set(bearer(customer.token)).expect(200);
    const events = inbox.body.items.map((n: { event: string }) => n.event);
    for (const e of ['job.equipment_received', 'job.inspection_completed', 'quotation.issued', 'quotation.approved', 'job.ready']) expect(events).toContain(e);
    const history = await c.prisma.statusHistory.count({ where: { entityType: 'JobCard', entityId: jobId } });
    expect(history).toBeGreaterThanOrEqual(10);
  });
});

describe('dashboard and settings', () => {
  it('returns live counts to staff with dashboard access only', async () => {
    const d = await api(c.app).get(`${A}/dashboard`).set(bearer(manager.token)).expect(200);
    expect(typeof d.body.counts.openJobs).toBe('number');
    expect(d.body.workload.some((w: { id: string }) => w.id === tech.technicianId)).toBe(true);
    await api(c.app).get(`${A}/dashboard`).set(bearer(tech.token)).expect(403);
  });

  it('validates service booking settings and working hours', async () => {
    await api(c.app).patch(`${A}/settings/services/${service.id}`).set(bearer(manager.token)).send({ bookingSuspended: true }).expect(400);
    const s = await api(c.app).patch(`${A}/settings/services/${service.id}`).set(bearer(manager.token)).send({ bookingSuspended: true, suspendedReason: 'Technician on leave' }).expect(200);
    expect(s.body.bookingSuspended).toBe(true);
    await api(c.app).patch(`${A}/settings/services/${service.id}`).set(bearer(manager.token)).send({ bookingSuspended: false }).expect(200);
    const o = await api(c.app).get(`${A}/settings`).set(bearer(manager.token)).expect(200);
    const days = o.body.hours.map((h: { weekday: number; opensAt: string; closesAt: string; isClosed: boolean }) => ({ weekday: h.weekday, opensAt: h.opensAt, closesAt: h.closesAt, isClosed: h.isClosed }));
    const bad = days.map((d: { isClosed: boolean }, i: number) => (i === 0 ? { ...d, isClosed: false, opensAt: '18:00', closesAt: '09:00' } : d));
    await api(c.app).put(`${A}/settings/working-hours`).set(bearer(manager.token)).send({ days: bad }).expect(400);
    await api(c.app).put(`${A}/settings/working-hours`).set(bearer(manager.token)).send({ days }).expect(200);
    await api(c.app).put(`${A}/settings/values`).set(bearer(manager.token)).send({ 'booking.slotMinutes': 17 }).expect(400);
    await api(c.app).put(`${A}/settings/values`).set(bearer(manager.token)).send({ 'not.a.setting': 1 }).expect(400);
    const rec = await staffLogin(c, 'RECEPTIONIST');
    await api(c.app).get(`${A}/settings`).set(bearer(rec.token)).expect(403);
  });
});

describe('staff, technicians and scheduling rules', () => {
  it('lets admins create staff and technicians, with role guards', async () => {
    const admin = await staffLogin(c, 'ADMIN');
    const u = uniq();
    const s = await api(c.app).post(`${A}/staff`).set(bearer(admin.token)).send({ name: 'New Receptionist', email: `rec${u}@calltofix.test`, roleKeys: ['RECEPTIONIST'] }).expect(201);
    expect(s.body.temporaryPassword).toBeTruthy();
    const login = await api(c.app).post(`${A}/auth/login`).set('X-Client', 'mobile').send({ identifier: `rec${u}@calltofix.test`, password: s.body.temporaryPassword }).expect(200);
    expect(login.body.accessToken).toBeTruthy();
    await api(c.app).post(`${A}/staff`).set(bearer(admin.token)).send({ name: 'Wannabe Owner', email: `own${u}@calltofix.test`, roleKeys: ['OWNER'] }).expect(403);
    await api(c.app).post(`${A}/staff`).set(bearer(manager.token)).send({ name: 'X', email: `x${u}@calltofix.test`, roleKeys: ['RECEPTIONIST'] }).expect(403);
    const skills = await api(c.app).get(`${A}/skills`).set(bearer(manager.token)).expect(200);
    const t = await api(c.app).post(`${A}/technicians`).set(bearer(manager.token)).send({ name: 'Ibrahim Tech', email: `tech${u}@calltofix.test`, skillIds: [skills.body[0].id] }).expect(201);
    expect(t.body.code).toMatch(/^TEC-\d{5}$/);
    await api(c.app).patch(`${A}/staff/${admin.userId}`).set(bearer(admin.token)).send({ status: 'DISABLED' }).expect(409);
  });

  it('requires a reason to reject and prevents technician double booking', async () => {
    const mk = () => api(c.app).post(`${A}/service-requests`).set(bearer(customer.token)).send({ equipmentId, serviceId: service.id, problemDescription: 'Check the lights please', serviceMethod: 'WORKSHOP' }).expect(201);
    const [a, b, x] = [await mk(), await mk(), await mk()];
    await api(c.app).post(`${A}/service-requests/${x.body.id}/reject`).set(bearer(manager.token)).send({}).expect(400);
    const rej = await api(c.app).post(`${A}/service-requests/${x.body.id}/reject`).set(bearer(manager.token)).send({ reason: 'We do not service this model' }).expect(200);
    expect(rej.body.status).toBe('REJECTED');
    const startsAt = await freeSlot();
    await api(c.app).post(`${A}/service-requests/${a.body.id}/confirm`).set(bearer(manager.token)).send({ startsAt, technicianId: tech.technicianId }).expect(200);
    await api(c.app).post(`${A}/service-requests/${b.body.id}/confirm`).set(bearer(manager.token)).send({ startsAt, technicianId: tech.technicianId }).expect(409);
    await api(c.app).post(`${A}/service-requests/${b.body.id}/confirm`).set(bearer(manager.token)).send({ startsAt, technicianId: tech.technicianId, override: true }).expect(409);
    const ok = await api(c.app).post(`${A}/service-requests/${b.body.id}/confirm`).set(bearer(manager.token)).send({ startsAt, technicianId: otherTech.technicianId }).expect(200);
    expect(ok.body.status).toBe('APPOINTMENT_CONFIRMED');
    const from = new Date(Date.parse(startsAt) - 3600_000).toISOString();
    const to = new Date(Date.parse(startsAt) + 4 * 3600_000).toISOString();
    const cal = await api(c.app).get(`${A}/appointments`).query({ from, to }).set(bearer(manager.token)).expect(200);
    const ids = (Array.isArray(cal.body) ? cal.body : cal.body.items).map((x: { serviceRequestId: string }) => x.serviceRequestId);
    expect(ids).toEqual(expect.arrayContaining([a.body.id, b.body.id]));
  });
});
