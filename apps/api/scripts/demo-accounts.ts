/**
 * Creates demo logins for a test website (idempotent; safe to run on every start).
 * Usage: DEMO_PASSWORD='...' node dist/scripts/demo-accounts.js
 * Creates: owner@demo.calltofix.mv, tech@demo.calltofix.mv, customer@demo.calltofix.mv (all with DEMO_PASSWORD)
 * and one motorbike for the demo customer. Never run this against the live business database.
 */
import { randomBytes } from 'node:crypto';
import argon2 from 'argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { NumberingService } from '../src/core/numbering.service.js';

const password = process.env.DEMO_PASSWORD ?? '';
if (password.length < 8 || !/[a-z]/i.test(password) || !/\d/.test(password)) {
  console.error('DEMO_PASSWORD must be at least 8 characters with a letter and a digit. Demo accounts not created.');
  process.exit(0);
}
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
const numbering = new NumberingService(prisma as never);
const business = await prisma.business.findUniqueOrThrow({ where: { slug: process.env.DEFAULT_BUSINESS_SLUG ?? 'call-to-fix' } });
const businessId = business.id;
const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
const role = (key: string) => prisma.role.findUniqueOrThrow({ where: { businessId_key: { businessId, key } } });

async function user(email: string, name: string, kind: 'STAFF' | 'CUSTOMER', roleKey: string, mobile: string) {
  const u = await prisma.user.upsert({
    where: { businessId_email: { businessId, email } },
    update: { passwordHash, status: 'ACTIVE', failedLogins: 0, lockedUntil: null },
    create: { businessId, kind, name, email, mobile, passwordHash },
  });
  const r = await role(roleKey);
  await prisma.userRole.upsert({ where: { userId_roleId: { userId: u.id, roleId: r.id } }, update: {}, create: { userId: u.id, roleId: r.id } });
  return u;
}

await user('owner@demo.calltofix.mv', 'Demo Owner', 'STAFF', 'OWNER', '7000001');

const techUser = await user('tech@demo.calltofix.mv', 'Demo Technician', 'STAFF', 'TECHNICIAN', '7000002');
if (!(await prisma.technician.findUnique({ where: { userId: techUser.id } }))) {
  const skills = await prisma.skill.findMany({ where: { businessId } });
  await prisma.technician.create({
    data: { businessId, userId: techUser.id, code: await numbering.next(businessId, 'TEC'), displayName: 'Demo Technician', phone: '7000002', color: '#0d9488', skills: { create: skills.map((s) => ({ skillId: s.id })) } },
  });
}

const custUser = await user('customer@demo.calltofix.mv', 'Demo Customer', 'CUSTOMER', 'CUSTOMER', '7000003');
let customer = await prisma.customer.findUnique({ where: { userId: custUser.id } });
if (!customer) {
  customer = await prisma.customer.create({ data: { businessId, code: await numbering.next(businessId, 'CUS'), userId: custUser.id, name: 'Demo Customer', mobile: '7000003', email: 'customer@demo.calltofix.mv', island: 'Malé' } });
}
if (!(await prisma.equipment.count({ where: { customerId: customer.id } }))) {
  const cat = await prisma.equipmentCategory.findFirst({ where: { businessId, slug: 'motorbikes' }, include: { types: true } });
  if (cat) {
    await prisma.equipment.create({
      data: {
        businessId, code: await numbering.next(businessId, 'EQ'), customerId: customer.id, categoryId: cat.id, typeId: cat.types[0]?.id ?? null,
        brand: 'Honda', model: 'Dio', serialNumber: 'DEMO-0001', customFields: { registrationNumber: 'P-DEMO1', mileage: 12000 }, meterReading: 12000,
        qrToken: randomBytes(16).toString('base64url'),
      },
    });
  }
}
console.log('Demo accounts ready: owner@demo.calltofix.mv, tech@demo.calltofix.mv, customer@demo.calltofix.mv');
await prisma.$disconnect();
