/**
 * Creates (or resets) the initial owner account.
 * Usage: ADMIN_EMAIL=owner@example.com ADMIN_NAME="Owner" ADMIN_PASSWORD='...' pnpm create-admin
 * If ADMIN_PASSWORD is omitted a strong random password is generated and printed once.
 */
import { randomBytes } from 'node:crypto';
import argon2 from 'argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const name = process.env.ADMIN_NAME?.trim() || 'Owner';
const roleKey = process.env.ADMIN_ROLE?.trim() || 'OWNER';
if (!email) {
  console.error('Set ADMIN_EMAIL (and optionally ADMIN_NAME, ADMIN_PASSWORD, ADMIN_ROLE).');
  process.exit(1);
}
const password = process.env.ADMIN_PASSWORD || randomBytes(12).toString('base64url');
if (password.length < 10) {
  console.error('ADMIN_PASSWORD must be at least 10 characters.');
  process.exit(1);
}
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
const slug = process.env.DEFAULT_BUSINESS_SLUG ?? 'call-to-fix';
const business = await prisma.business.findUnique({ where: { slug } });
if (!business) {
  console.error(`Business "${slug}" not found. Run "pnpm seed" first.`);
  process.exit(1);
}
if (process.env.ADMIN_SKIP_IF_EXISTS === 'true') {
  // First-run bootstrap on a hosted server: never reset a password that the owner has since changed.
  const existing = await prisma.user.findUnique({ where: { businessId_email: { businessId: business.id, email } } });
  if (existing) {
    console.log(`Staff account ${email} already exists; leaving it unchanged.`);
    await prisma.$disconnect();
    process.exit(0);
  }
}
const role = await prisma.role.findUniqueOrThrow({ where: { businessId_key: { businessId: business.id, key: roleKey } } });
const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
const user = await prisma.user.upsert({
  where: { businessId_email: { businessId: business.id, email } },
  update: { passwordHash, status: 'ACTIVE', failedLogins: 0, lockedUntil: null },
  create: { businessId: business.id, kind: 'STAFF', name, email, passwordHash },
});
await prisma.userRole.upsert({
  where: { userId_roleId: { userId: user.id, roleId: role.id } },
  update: {},
  create: { userId: user.id, roleId: role.id },
});
await prisma.auditLog.create({ data: { businessId: business.id, action: 'admin.bootstrap', entityType: 'User', entityId: user.id } });
console.log(`Staff account ready: ${email} (${role.name})`);
if (!process.env.ADMIN_PASSWORD) console.log(`Temporary password (shown once, change it after first login): ${password}`);
await prisma.$disconnect();
