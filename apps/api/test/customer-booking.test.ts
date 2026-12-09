import { beforeAll, describe, expect, it } from 'vitest';
import { api, bearer, getCtx, registerCustomer, staffLogin, uniq, type Ctx } from './helpers.js';

let c: Ctx;
let customer: Awaited<ReturnType<typeof registerCustomer>>;
let motoCat: { id: string; types: { id: string }[] };

const today = () => new Date().toISOString().slice(0, 10);
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

async function registerBike(token: string) {
  const r = await api(c.app).post('/api/v1/equipment').set(bearer(token)).send({
    categoryId: motoCat.id, typeId: motoCat.types[0]!.id, brand: 'Honda', model: 'Dio', serialNumber: `SN${uniq()}`,
    customFields: { registrationNumber: `P${uniq()}`, mileage: '12000' },
  });
  expect(r.status).toBe(201);
  return r.body;
}

/** A dedicated auto-bookable service + skill + one technician, isolated from other tests. */
async function isolatedService(minutes = 60) {
  const u = uniq();
  const skill = await c.prisma.skill.create({ data: { businessId: c.businessId, name: `Skill ${u}` } });
  const cat = await c.prisma.serviceCategory.findFirstOrThrow({ where: { businessId: c.businessId, slug: 'motorbikes' } });
  const service = await c.prisma.service.create({
    data: {
      businessId: c.businessId, categoryId: cat.id, name: `Test service ${u}`, slug: `test-${u}`, durationMinutes: minutes,
      bookingMethod: 'AUTOMATIC', serviceMethods: ['WORKSHOP', 'ON_SITE'], skills: { create: { skillId: skill.id } },
    },
  });
  const tech = await staffLogin(c, 'TECHNICIAN', { technician: true, skills: [skill.name] });
  return { service, tech, skill };
}

async function firstOpenSlot(serviceId: string, method = 'WORKSHOP') {
  const r = await api(c.app).get('/api/v1/booking/availability').query({ serviceId, from: addDays(today(), 1), days: 14, serviceMethod: method }).expect(200);
  const day = r.body.days.find((d: { slots: unknown[] }) => d.slots.length);
  expect(day).toBeDefined();
  return { day, slot: day.slots[0] as { start: string; end: string } };
}

beforeAll(async () => {
  c = await getCtx();
  customer = await registerCustomer(c.app);
  const cats = await api(c.app).get('/api/v1/public/equipment-categories').expect(200);
  motoCat = cats.body.find((x: { slug: string }) => x.slug === 'motorbikes');
});

describe('public catalogue', () => {
  it('lists the seeded service categories and services from the database', async () => {
    const r = await api(c.app).get('/api/v1/public/catalogue').expect(200);
    expect(r.body.length).toBeGreaterThanOrEqual(5);
    expect(r.body[0].services.length).toBeGreaterThan(0);
    const b = await api(c.app).get('/api/v1/public/business').expect(200);
    expect(b.body.currency).toBe('MVR');
    expect(b.body.hours).toHaveLength(7);
  });
});

describe('equipment registration', () => {
  it('saves equipment with a unique ID, QR code and validated category fields', async () => {
    const eq = await registerBike(customer.token);
    expect(eq.code).toMatch(/^EQ-\d{5}$/);
    expect(eq.qrUrl).toContain('/q/');
    expect(eq.customFields.mileage).toBe(12000);
    expect(eq.meterReading).toBe(12000);
    // Default maintenance plan (mileage based) applied.
    expect(eq.maintenanceSchedules.length).toBeGreaterThan(0);
    const qr = await api(c.app).get(`/api/v1/equipment/${eq.id}/qr.png`).set(bearer(customer.token)).expect(200);
    expect(qr.headers['content-type']).toBe('image/png');
    expect(qr.body.length).toBeGreaterThan(500);
    const token = eq.qrUrl.split('/q/')[1];
    await api(c.app).get(`/api/v1/equipment/qr/${token}`).set(bearer(customer.token)).expect(200);
  });

  it('enforces required category fields', async () => {
    const r = await api(c.app).post('/api/v1/equipment').set(bearer(customer.token)).send({ categoryId: motoCat.id, customFields: {} }).expect(400);
    expect(r.body.fieldErrors['customFields.registrationNumber']).toBeDefined();
  });

  it('prevents customers from seeing other customers\' equipment', async () => {
    const eq = await registerBike(customer.token);
    const other = await registerCustomer(c.app);
    await api(c.app).get(`/api/v1/equipment/${eq.id}`).set(bearer(other.token)).expect(404);
    await api(c.app).get(`/api/v1/equipment/${eq.id}/qr.png`).set(bearer(other.token)).expect(404);
    const list = await api(c.app).get('/api/v1/equipment').set(bearer(other.token)).expect(200);
    expect(list.body.total).toBe(0);
    await api(c.app).put(`/api/v1/equipment/${eq.id}`).set(bearer(other.token)).send({ categoryId: motoCat.id, customFields: { registrationNumber: 'X' } }).expect(404);
  });

  it('lets a customer update their profile while equipment history stays linked', async () => {
    const eq = await registerBike(customer.token);
    await api(c.app).patch('/api/v1/portal/profile').set(bearer(customer.token)).send({ address: 'H. Example, Malé', island: 'Hulhumalé' }).expect(200);
    const again = await api(c.app).get(`/api/v1/equipment/${eq.id}`).set(bearer(customer.token)).expect(200);
    expect(again.body.customer.id).toBe(customer.user.customerId);
  });
});

describe('workshop-confirmed booking (method B)', () => {
  it('creates a request number and notifies the workshop', async () => {
    const eq = await registerBike(customer.token);
    const service = await c.prisma.service.findFirstOrThrow({ where: { businessId: c.businessId, name: 'Engine troubleshooting' } });
    const staff = await staffLogin(c, 'RECEPTIONIST');
    const r = await api(c.app).post('/api/v1/service-requests').set(bearer(customer.token)).send({
      equipmentId: eq.id, serviceId: service.id, problemDescription: 'Engine will not start in the morning', serviceMethod: 'WORKSHOP',
      preferredDate: addDays(today(), 2), preferredTime: '10:00',
    });
    expect(r.status).toBe(201);
    expect(r.body.number).toMatch(/^SR-\d{4}-\d{5}$/);
    expect(r.body.status).toBe('NEW');
    const staffInbox = await api(c.app).get('/api/v1/notifications').set(bearer(staff.token)).expect(200);
    expect(staffInbox.body.items.some((n: { event: string }) => n.event === 'request.new_for_staff')).toBe(true);
    const mine = await api(c.app).get('/api/v1/notifications').set(bearer(customer.token)).expect(200);
    expect(mine.body.items.some((n: { subject: string }) => n.subject.includes(r.body.number))).toBe(true);
  });

  it('rejects a service that does not match the equipment category', async () => {
    const eq = await registerBike(customer.token);
    const acService = await c.prisma.service.findFirstOrThrow({ where: { businessId: c.businessId, name: 'Gas charging' } });
    await api(c.app).post('/api/v1/service-requests').set(bearer(customer.token)).send({
      equipmentId: eq.id, serviceId: acService.id, problemDescription: 'Wrong category test', serviceMethod: 'ON_SITE', serviceLocation: 'Malé',
    }).expect(400);
  });

  it('lets the customer cancel their own request but not someone else\'s', async () => {
    const eq = await registerBike(customer.token);
    const service = await c.prisma.service.findFirstOrThrow({ where: { businessId: c.businessId, name: 'Engine troubleshooting' } });
    const r = await api(c.app).post('/api/v1/service-requests').set(bearer(customer.token)).send({
      equipmentId: eq.id, serviceId: service.id, problemDescription: 'Strange noise from engine', serviceMethod: 'WORKSHOP',
    }).expect(201);
    const other = await registerCustomer(c.app);
    await api(c.app).get(`/api/v1/service-requests/${r.body.id}`).set(bearer(other.token)).expect(404);
    await api(c.app).post(`/api/v1/service-requests/${r.body.id}/cancel`).set(bearer(other.token)).send({}).expect(404);
    const cancelled = await api(c.app).post(`/api/v1/service-requests/${r.body.id}/cancel`).set(bearer(customer.token)).send({ reason: 'Fixed it myself' }).expect(200);
    expect(cancelled.body.status).toBe('CANCELLED');
  });
});

describe('automatic booking (method A)', () => {
  it('shows slots, reserves one and removes it from availability', async () => {
    const { service, tech } = await isolatedService(60);
    const eq = await registerBike(customer.token);
    const { day, slot } = await firstOpenSlot(service.id);
    const r = await api(c.app).post('/api/v1/service-requests').set(bearer(customer.token)).send({
      equipmentId: eq.id, serviceId: service.id, problemDescription: 'Periodic service please', serviceMethod: 'WORKSHOP', slotStart: slot.start,
    }).expect(201);
    expect(r.body.status).toBe('APPOINTMENT_CONFIRMED');
    expect(r.body.appointments[0].status).toBe('CONFIRMED');
    expect(r.body.appointments[0].technician.id).toBe(tech.technicianId);
    expect(new Date(r.body.appointments[0].startsAt).toISOString()).toBe(slot.start);

    const after = await api(c.app).get('/api/v1/booking/availability').query({ serviceId: service.id, from: day.date, days: 1, serviceMethod: 'WORKSHOP' }).expect(200);
    expect(after.body.days[0].slots.find((s: { start: string }) => s.start === slot.start)).toBeUndefined();
  });

  it('requires a slot for automatic services', async () => {
    const { service } = await isolatedService(30);
    const eq = await registerBike(customer.token);
    const r = await api(c.app).post('/api/v1/service-requests').set(bearer(customer.token)).send({
      equipmentId: eq.id, serviceId: service.id, problemDescription: 'No slot given', serviceMethod: 'WORKSHOP',
    }).expect(400);
    expect(r.body.fieldErrors.slotStart).toBeDefined();
  });

  it('prevents double booking under concurrent requests', async () => {
    const { service } = await isolatedService(60);
    const a = await registerCustomer(c.app);
    const b = await registerCustomer(c.app);
    const [ea, eb] = [await registerBike(a.token), await registerBike(b.token)];
    const { slot } = await firstOpenSlot(service.id);
    const send = (tok: string, eqId: string) =>
      api(c.app).post('/api/v1/service-requests').set(bearer(tok)).send({
        equipmentId: eqId, serviceId: service.id, problemDescription: 'Race condition test', serviceMethod: 'WORKSHOP', slotStart: slot.start,
      });
    const results = await Promise.all([send(a.token, ea.id), send(b.token, eb.id)]);
    const codes = results.map((r) => r.status).sort();
    expect(codes).toEqual([201, 409]);
    const count = await c.prisma.appointment.count({ where: { serviceRequest: { serviceId: service.id }, status: 'CONFIRMED' } });
    expect(count).toBe(1);
    // The failed attempt did not leave a half-created request behind.
    expect(await c.prisma.serviceRequest.count({ where: { serviceId: service.id } })).toBe(1);
  });

  it('applies on-site travel buffers between appointments', async () => {
    const { service } = await isolatedService(60);
    const eq = await registerBike(customer.token);
    const { day, slot } = await firstOpenSlot(service.id, 'ON_SITE');
    await api(c.app).post('/api/v1/service-requests').set(bearer(customer.token)).send({
      equipmentId: eq.id, serviceId: service.id, problemDescription: 'On-site test', serviceMethod: 'ON_SITE', serviceLocation: 'Malé', slotStart: slot.start,
    }).expect(201);
    const after = await api(c.app).get('/api/v1/booking/availability').query({ serviceId: service.id, from: day.date, days: 1, serviceMethod: 'ON_SITE', island: 'Malé' }).expect(200);
    const starts = after.body.days[0].slots.map((s: { start: string }) => Date.parse(s.start));
    const booked = Date.parse(slot.start);
    // Malé buffer is 30 min: next on-site slot must start >= booked + 60 + 30 + 30 minutes.
    expect(starts.every((s: number) => s >= booked + 120 * 60000 || s + 120 * 60000 <= booked)).toBe(true);
  });

  it('respects technician time off and holidays', async () => {
    const { service, tech } = await isolatedService(60);
    const { day } = await firstOpenSlot(service.id);
    const dayStart = new Date(`${day.date}T00:00:00+05:00`);
    await c.prisma.technicianAvailability.create({
      data: { businessId: c.businessId, technicianId: tech.technicianId!, startsAt: dayStart, endsAt: new Date(dayStart.getTime() + 86400000), reason: 'Leave' },
    });
    const r = await api(c.app).get('/api/v1/booking/availability').query({ serviceId: service.id, from: day.date, days: 1, serviceMethod: 'WORKSHOP' }).expect(200);
    expect(r.body.days[0].slots).toHaveLength(0);
    const nextDay = addDays(day.date, 1);
    await c.prisma.holiday.create({ data: { businessId: c.businessId, date: new Date(`${nextDay}T00:00:00Z`), name: 'Test holiday' } });
    const h = await api(c.app).get('/api/v1/booking/availability').query({ serviceId: service.id, from: nextDay, days: 1, serviceMethod: 'WORKSHOP' }).expect(200);
    expect(h.body.days[0].closed).toBe(true);
    await c.prisma.holiday.deleteMany({ where: { name: 'Test holiday' } });
  });

  it('suspended booking falls back to workshop confirmation', async () => {
    const { service } = await isolatedService(30);
    await c.prisma.service.update({ where: { id: service.id }, data: { bookingSuspended: true } });
    const avail = await api(c.app).get('/api/v1/booking/availability').query({ serviceId: service.id, from: addDays(today(), 1), days: 3 }).expect(200);
    expect(avail.body.suspended).toBe(true);
    expect(avail.body.days).toHaveLength(0);
    const eq = await registerBike(customer.token);
    const r = await api(c.app).post('/api/v1/service-requests').set(bearer(customer.token)).send({
      equipmentId: eq.id, serviceId: service.id, problemDescription: 'Suspended service test', serviceMethod: 'WORKSHOP',
    }).expect(201);
    expect(r.body.bookingMethod).toBe('CONFIRMATION_REQUIRED');
    expect(r.body.status).toBe('NEW');
  });
});

describe('portal summary', () => {
  it('returns live counters', async () => {
    const r = await api(c.app).get('/api/v1/portal/summary').set(bearer(customer.token)).expect(200);
    expect(r.body.equipment).toBeGreaterThan(0);
    expect(r.body.activeRequests).toBeGreaterThan(0);
    const staff = await staffLogin(c, 'RECEPTIONIST');
    await api(c.app).get('/api/v1/portal/summary').set(bearer(staff.token)).expect(403);
  });
});
