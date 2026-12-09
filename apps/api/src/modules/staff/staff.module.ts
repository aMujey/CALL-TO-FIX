import { Body, Controller, Delete, Get, HttpCode, Injectable, Module, Param, ParseUUIDPipe, Patch, Post, Put } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { emailSchema, passwordSchema, PERMISSIONS, phoneSchema } from '@ctf/shared';
import { conflict, CurrentUser, forbidden, notFound, RequireAnyPermission, RequirePermissions, StaffOnly, validationError, ZodPipe } from '../../common/http.js';
import type { RequestUser } from '../../common/request-user.js';
import { AuditService } from '../../core/audit.service.js';
import { NumberingService } from '../../core/numbering.service.js';
import { PrismaService } from '../../core/prisma.service.js';
import { hashPassword } from '../auth/auth.service.js';

const staffInput = z.object({
  name: z.string().trim().min(2).max(120),
  email: emailSchema,
  mobile: phoneSchema.optional().or(z.literal('')).transform((v) => v || null),
  roleKeys: z.array(z.string().max(40)).min(1, 'Choose at least one role'),
  password: passwordSchema.optional(),
});
const staffUpdate = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  mobile: phoneSchema.optional().or(z.literal('')).transform((v) => v || null),
  roleKeys: z.array(z.string().max(40)).min(1).optional(),
  status: z.enum(['ACTIVE', 'DISABLED']).optional(),
});
const technicianInput = z.object({
  userId: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(120).optional(),
  email: emailSchema.optional(),
  mobile: phoneSchema.optional().or(z.literal('')).transform((v) => v || null),
  password: passwordSchema.optional(),
  skillIds: z.array(z.string().uuid()).default([]),
  maxJobsPerDay: z.coerce.number().int().min(1).max(50).default(8),
  doesOnSite: z.boolean().default(true),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#2563eb'),
});
const technicianUpdate = z.object({
  displayName: z.string().trim().min(2).max(120).optional(),
  phone: phoneSchema.optional().or(z.literal('')).transform((v) => v || null),
  skillIds: z.array(z.string().uuid()).optional(),
  maxJobsPerDay: z.coerce.number().int().min(1).max(50).optional(),
  doesOnSite: z.boolean().optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  isActive: z.boolean().optional(),
});
const timeOff = z.object({ startsAt: z.iso.datetime({ offset: true }), endsAt: z.iso.datetime({ offset: true }), reason: z.string().trim().max(200).default('Unavailable') })
  .refine((v) => Date.parse(v.endsAt) > Date.parse(v.startsAt), { message: 'End must be after start', path: ['endsAt'] });
const roleInput = z.object({ name: z.string().trim().min(2).max(60), permissions: z.array(z.string()).max(100) });

const tempPassword = () => `${randomBytes(9).toString('base64url')}9a`;

@Injectable()
export class StaffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly numbering: NumberingService,
  ) {}

  private async roles(businessId: string, keys: string[]) {
    const roles = await this.prisma.role.findMany({ where: { businessId, key: { in: keys }, isStaff: true } });
    if (roles.length !== new Set(keys).size) throw validationError({ roleKeys: 'Unknown role' });
    return roles;
  }

  private guardOwner(actor: RequestUser, keys: string[]) {
    // Only an owner can create or grant the owner role.
    if (keys.includes('OWNER') && !actor.roles.includes('OWNER')) throw forbidden('Only an owner can assign the Owner role');
  }

  async createStaff(actor: RequestUser, input: z.infer<typeof staffInput>) {
    this.guardOwner(actor, input.roleKeys);
    const roles = await this.roles(actor.businessId, input.roleKeys);
    const exists = await this.prisma.user.findFirst({ where: { businessId: actor.businessId, OR: [{ email: input.email }, ...(input.mobile ? [{ mobile: input.mobile }] : [])] } });
    if (exists) throw conflict('A user with this email or mobile already exists');
    const password = input.password ?? tempPassword();
    const user = await this.prisma.user.create({
      data: {
        businessId: actor.businessId, kind: 'STAFF', name: input.name, email: input.email, mobile: input.mobile,
        passwordHash: await hashPassword(password), roles: { create: roles.map((r) => ({ roleId: r.id })) },
      },
      select: { id: true, name: true, email: true },
    });
    await this.audit.log(actor, { action: 'staff.create', entityType: 'User', entityId: user.id, after: { ...user, roles: input.roleKeys } });
    return { ...user, temporaryPassword: input.password ? undefined : password };
  }

  async updateStaff(actor: RequestUser, id: string, input: z.infer<typeof staffUpdate>) {
    const u = await this.prisma.user.findFirst({ where: { id, businessId: actor.businessId, kind: 'STAFF' }, include: { roles: { include: { role: true } } } });
    if (!u) throw notFound('Staff member');
    const currentKeys = u.roles.map((r) => r.role.key);
    if (currentKeys.includes('OWNER') && !actor.roles.includes('OWNER')) throw forbidden('Only an owner can change an owner account');
    if (id === actor.id && (input.status === 'DISABLED' || (input.roleKeys && !input.roleKeys.some((k) => ['OWNER', 'ADMIN'].includes(k)) && currentKeys.some((k) => ['OWNER', 'ADMIN'].includes(k))))) {
      throw conflict('You cannot disable yourself or remove your own administrator access');
    }
    if (input.roleKeys) this.guardOwner(actor, input.roleKeys);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id }, data: { name: input.name, mobile: input.mobile, status: input.status } });
      if (input.roleKeys) {
        const roles = await this.roles(actor.businessId, input.roleKeys);
        await tx.userRole.deleteMany({ where: { userId: id } });
        await tx.userRole.createMany({ data: roles.map((r) => ({ userId: id, roleId: r.id })) });
      }
      if (input.status === 'DISABLED') await tx.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
      await this.audit.log(actor, { action: 'staff.update', entityType: 'User', entityId: id, before: { roles: currentKeys, status: u.status }, after: input }, tx);
    });
    return this.listStaff(actor).then((l) => l.find((x) => x.id === id));
  }

  async resetStaffPassword(actor: RequestUser, id: string) {
    const u = await this.prisma.user.findFirst({ where: { id, businessId: actor.businessId, kind: 'STAFF' }, include: { roles: { include: { role: true } } } });
    if (!u) throw notFound('Staff member');
    if (u.roles.some((r) => r.role.key === 'OWNER') && !actor.roles.includes('OWNER')) throw forbidden();
    const password = tempPassword();
    await this.prisma.user.update({ where: { id }, data: { passwordHash: await hashPassword(password), failedLogins: 0, lockedUntil: null } });
    await this.prisma.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    await this.audit.log(actor, { action: 'staff.password_reset', entityType: 'User', entityId: id });
    return { temporaryPassword: password };
  }

  listStaff(actor: RequestUser) {
    return this.prisma.user.findMany({
      where: { businessId: actor.businessId, kind: 'STAFF' },
      orderBy: { name: 'asc' },
      select: {
        id: true, name: true, email: true, mobile: true, status: true, lastLoginAt: true, createdAt: true,
        roles: { select: { role: { select: { key: true, name: true } } } },
        technician: { select: { id: true, isActive: true } },
      },
    });
  }

  listRoles(actor: RequestUser) {
    return this.prisma.role.findMany({
      where: { businessId: actor.businessId },
      orderBy: { name: 'asc' },
      include: { permissions: { select: { permissionKey: true } }, _count: { select: { users: true } } },
    });
  }

  async updateRole(actor: RequestUser, id: string, input: z.infer<typeof roleInput>) {
    const role = await this.prisma.role.findFirst({ where: { id, businessId: actor.businessId } });
    if (!role) throw notFound('Role');
    if (['OWNER', 'CUSTOMER'].includes(role.key)) throw conflict('This role cannot be edited');
    const valid = input.permissions.filter((p) => p in PERMISSIONS);
    await this.prisma.$transaction(async (tx) => {
      await tx.role.update({ where: { id }, data: { name: input.name } });
      await tx.rolePermission.deleteMany({ where: { roleId: id } });
      await tx.rolePermission.createMany({ data: valid.map((permissionKey) => ({ roleId: id, permissionKey })) });
      await this.audit.log(actor, { action: 'role.update', entityType: 'Role', entityId: id, after: { name: input.name, permissions: valid } }, tx);
    });
    return this.listRoles(actor).then((r) => r.find((x) => x.id === id));
  }

  // ── Technicians ──

  listTechnicians(actor: RequestUser) {
    return this.prisma.technician.findMany({
      where: { businessId: actor.businessId },
      orderBy: [{ isActive: 'desc' }, { displayName: 'asc' }],
      include: {
        skills: { include: { skill: true } },
        user: { select: { id: true, email: true, mobile: true, status: true } },
        availability: { where: { endsAt: { gte: new Date() } }, orderBy: { startsAt: 'asc' } },
        _count: { select: { assignments: { where: { removedAt: null, jobCard: { status: { notIn: ['DELIVERED', 'CLOSED', 'CANCELLED'] } } } } } },
      },
    });
  }

  async createTechnician(actor: RequestUser, input: z.infer<typeof technicianInput>) {
    const skills = await this.prisma.skill.findMany({ where: { businessId: actor.businessId, id: { in: input.skillIds } } });
    if (skills.length !== input.skillIds.length) throw validationError({ skillIds: 'Unknown skill' });
    let temporaryPassword: string | undefined;
    const tech = await this.prisma.$transaction(async (tx) => {
      let userId = input.userId;
      let name = input.name;
      if (userId) {
        const u = await tx.user.findFirst({ where: { id: userId, businessId: actor.businessId, kind: 'STAFF' }, include: { technician: true } });
        if (!u) throw validationError({ userId: 'Staff member not found' });
        if (u.technician) throw conflict('This staff member already has a technician profile');
        name ??= u.name;
      } else {
        if (!input.name || !input.email) throw validationError({ name: 'Name is required', email: 'Email is required' });
        const exists = await tx.user.findFirst({ where: { businessId: actor.businessId, OR: [{ email: input.email }, ...(input.mobile ? [{ mobile: input.mobile }] : [])] } });
        if (exists) throw conflict('A user with this email or mobile already exists');
        const role = await tx.role.findUniqueOrThrow({ where: { businessId_key: { businessId: actor.businessId, key: 'TECHNICIAN' } } });
        const password = input.password ?? tempPassword();
        if (!input.password) temporaryPassword = password;
        const u = await tx.user.create({
          data: {
            businessId: actor.businessId, kind: 'STAFF', name: input.name, email: input.email, mobile: input.mobile,
            passwordHash: await hashPassword(password), roles: { create: { roleId: role.id } },
          },
        });
        userId = u.id;
      }
      const t = await tx.technician.create({
        data: {
          businessId: actor.businessId, userId: userId!, code: await this.numbering.next(actor.businessId, 'TEC', tx), displayName: name!,
          phone: input.mobile, maxJobsPerDay: input.maxJobsPerDay, doesOnSite: input.doesOnSite, color: input.color,
          skills: { create: skills.map((s) => ({ skillId: s.id })) },
        },
      });
      await this.audit.log(actor, { action: 'technician.create', entityType: 'Technician', entityId: t.id, after: { ...t, skills: input.skillIds } }, tx);
      return t;
    });
    return { ...tech, temporaryPassword };
  }

  async updateTechnician(actor: RequestUser, id: string, input: z.infer<typeof technicianUpdate>) {
    const t = await this.prisma.technician.findFirst({ where: { id, businessId: actor.businessId } });
    if (!t) throw notFound('Technician');
    await this.prisma.$transaction(async (tx) => {
      const { skillIds, ...rest } = input;
      await tx.technician.update({ where: { id }, data: rest });
      if (skillIds) {
        const skills = await tx.skill.findMany({ where: { businessId: actor.businessId, id: { in: skillIds } } });
        await tx.technicianSkill.deleteMany({ where: { technicianId: id } });
        await tx.technicianSkill.createMany({ data: skills.map((s) => ({ technicianId: id, skillId: s.id })) });
      }
      await this.audit.log(actor, { action: 'technician.update', entityType: 'Technician', entityId: id, before: t, after: input }, tx);
    });
    return this.listTechnicians(actor).then((l) => l.find((x) => x.id === id));
  }

  async addTimeOff(actor: RequestUser, technicianId: string, input: z.infer<typeof timeOff>) {
    const t = await this.prisma.technician.findFirst({ where: { id: technicianId, businessId: actor.businessId } });
    if (!t) throw notFound('Technician');
    const clash = await this.prisma.appointment.count({
      where: { technicianId, status: { in: ['PROPOSED', 'CONFIRMED'] }, startsAt: { lt: new Date(input.endsAt) }, endsAt: { gt: new Date(input.startsAt) } },
    });
    const row = await this.prisma.technicianAvailability.create({
      data: { businessId: actor.businessId, technicianId, startsAt: new Date(input.startsAt), endsAt: new Date(input.endsAt), reason: input.reason },
    });
    await this.audit.log(actor, { action: 'technician.time_off', entityType: 'Technician', entityId: technicianId, after: row });
    return { ...row, conflictingAppointments: clash };
  }

  async removeTimeOff(actor: RequestUser, technicianId: string, id: string) {
    const r = await this.prisma.technicianAvailability.deleteMany({ where: { id, technicianId, businessId: actor.businessId } });
    if (!r.count) throw notFound('Time off');
    await this.audit.log(actor, { action: 'technician.time_off_removed', entityType: 'Technician', entityId: technicianId, before: { id } });
  }
}

@StaffOnly()
@Controller()
export class StaffController {
  constructor(
    private readonly svc: StaffService,
    private readonly prisma: PrismaService,
  ) {}

  @RequirePermissions('users.manage')
  @Get('staff')
  list(@CurrentUser() u: RequestUser) {
    return this.svc.listStaff(u);
  }

  /** Lightweight list for assignment dropdowns. */
  @RequireAnyPermission('requests.manage', 'jobs.manage', 'users.manage')
  @Get('staff/options')
  options(@CurrentUser() u: RequestUser) {
    return this.prisma.user.findMany({ where: { businessId: u.businessId, kind: 'STAFF', status: 'ACTIVE' }, select: { id: true, name: true }, orderBy: { name: 'asc' } });
  }

  @RequirePermissions('users.manage')
  @Post('staff')
  create(@CurrentUser() u: RequestUser, @Body(new ZodPipe(staffInput)) b: z.infer<typeof staffInput>) {
    return this.svc.createStaff(u, b);
  }

  @RequirePermissions('users.manage')
  @Patch('staff/:id')
  update(@CurrentUser() u: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(staffUpdate)) b: z.infer<typeof staffUpdate>) {
    return this.svc.updateStaff(u, id, b);
  }

  @RequirePermissions('users.manage')
  @HttpCode(200)
  @Post('staff/:id/reset-password')
  resetPassword(@CurrentUser() u: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.resetStaffPassword(u, id);
  }

  @RequirePermissions('users.manage')
  @Get('roles')
  roles(@CurrentUser() u: RequestUser) {
    return this.svc.listRoles(u);
  }

  @RequirePermissions('users.manage')
  @Put('roles/:id')
  updateRole(@CurrentUser() u: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(roleInput)) b: z.infer<typeof roleInput>) {
    return this.svc.updateRole(u, id, b);
  }

  @Get('permissions')
  @RequirePermissions('users.manage')
  permissions() {
    return Object.entries(PERMISSIONS).map(([key, description]) => ({ key, description }));
  }

  @RequireAnyPermission('technicians.manage', 'jobs.manage', 'appointments.read', 'requests.manage')
  @Get('technicians')
  technicians(@CurrentUser() u: RequestUser) {
    return this.svc.listTechnicians(u);
  }

  @RequireAnyPermission('technicians.manage', 'settings.manage')
  @Get('skills')
  skills(@CurrentUser() u: RequestUser) {
    return this.prisma.skill.findMany({ where: { businessId: u.businessId }, orderBy: { name: 'asc' } });
  }

  @RequirePermissions('technicians.manage')
  @Post('technicians')
  createTech(@CurrentUser() u: RequestUser, @Body(new ZodPipe(technicianInput)) b: z.infer<typeof technicianInput>) {
    return this.svc.createTechnician(u, b);
  }

  @RequirePermissions('technicians.manage')
  @Patch('technicians/:id')
  updateTech(@CurrentUser() u: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(technicianUpdate)) b: z.infer<typeof technicianUpdate>) {
    return this.svc.updateTechnician(u, id, b);
  }

  @RequirePermissions('technicians.manage')
  @Post('technicians/:id/time-off')
  addTimeOff(@CurrentUser() u: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(timeOff)) b: z.infer<typeof timeOff>) {
    return this.svc.addTimeOff(u, id, b);
  }

  @RequirePermissions('technicians.manage')
  @HttpCode(200)
  @Delete('technicians/:id/time-off/:offId')
  async removeTimeOff(@CurrentUser() u: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Param('offId', ParseUUIDPipe) offId: string) {
    await this.svc.removeTimeOff(u, id, offId);
    return { ok: true };
  }
}

@Module({ controllers: [StaffController], providers: [StaffService] })
export class StaffModule {}
