import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import argon2 from 'argon2';
import { TEST_DB } from './global-setup.js';

process.env.DATABASE_URL = TEST_DB;
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123456';
process.env.NODE_ENV = 'test';
process.env.DISABLE_SCHEDULER = 'true';
process.env.WEB_ORIGINS = 'http://localhost:3000';
process.env.STORAGE_LOCAL_DIR = '/tmp/ctf-test-uploads';
process.env.RATE_LIMIT_PER_MIN = '100000';
process.env.AUTH_RATE_LIMIT_PER_MIN = '100000';

const { createApp } = await import('../src/bootstrap.js');
const { PrismaService } = await import('../src/core/prisma.service.js');
const { seedReferenceData } = await import('../src/core/seed.js');

export type Ctx = { app: INestApplication; prisma: InstanceType<typeof PrismaService>; businessId: string };

let ctx: Ctx | undefined;

export async function getCtx(): Promise<Ctx> {
  if (ctx) return ctx;
  const app = await createApp();
  await app.init();
  const prisma = app.get(PrismaService);
  const business = await seedReferenceData(prisma);
  ctx = { app, prisma, businessId: business.id };
  return ctx;
}

export const api = (app: INestApplication) => request(app.getHttpServer());

let seq = 0;
export const uniq = () => `${Date.now().toString(36)}${(seq++).toString(36)}`;
export const uniqMobile = () => `7${String(Math.floor(Math.random() * 1e6)).padStart(6, '0')}`;

/** Registers a customer and returns a bearer token (mobile-client style). */
export async function registerCustomer(app: INestApplication, overrides: Record<string, unknown> = {}) {
  const u = uniq();
  const body = { name: `Customer ${u}`, mobile: uniqMobile(), email: `c${u}@example.com`, island: 'Malé', password: 'secret123', ...overrides };
  const res = await api(app).post('/api/v1/auth/register').set('X-Client', 'mobile').send(body).expect(201);
  const me = await api(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${res.body.accessToken}`).expect(200);
  return { token: res.body.accessToken as string, refreshToken: res.body.refreshToken as string, user: me.body, body };
}

/** Creates a staff user with the given role directly in the DB and logs in. */
export async function staffLogin(c: Ctx, roleKey: string, opts: { technician?: boolean; skills?: string[] } = {}) {
  const u = uniq();
  const email = `${roleKey.toLowerCase()}${u}@calltofix.test`;
  const role = await c.prisma.role.findUniqueOrThrow({ where: { businessId_key: { businessId: c.businessId, key: roleKey } } });
  const user = await c.prisma.user.create({
    data: {
      businessId: c.businessId, kind: 'STAFF', name: `${roleKey} ${u}`, email,
      passwordHash: await argon2.hash('StaffPass123', { type: argon2.argon2id }),
      roles: { create: { roleId: role.id } },
    },
  });
  let technicianId: string | undefined;
  if (opts.technician) {
    const skills = await c.prisma.skill.findMany({ where: { businessId: c.businessId, ...(opts.skills ? { name: { in: opts.skills } } : {}) } });
    const t = await c.prisma.technician.create({
      data: {
        businessId: c.businessId, userId: user.id, code: `TEC-${u}`, displayName: user.name,
        skills: { create: skills.map((s) => ({ skillId: s.id })) },
      },
    });
    technicianId = t.id;
  }
  const res = await api(c.app).post('/api/v1/auth/login').set('X-Client', 'mobile').send({ identifier: email, password: 'StaffPass123' }).expect(200);
  return { token: res.body.accessToken as string, userId: user.id, technicianId, email };
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
