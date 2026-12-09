import { Injectable, UnauthorizedException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import argon2 from 'argon2';
import type { RegisterInput, LoginInput } from '@ctf/shared';
import { conflict, badRequest } from '../../common/http.js';
import { AuditService } from '../../core/audit.service.js';
import { BusinessService } from '../../core/business.service.js';
import { config } from '../../core/config.js';
import { NumberingService } from '../../core/numbering.service.js';
import { PrismaService } from '../../core/prisma.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { randomToken, sha256, signAccessToken } from './tokens.js';

const MAX_FAILED = 5;
const LOCK_MINUTES = 15;

export interface ClientInfo {
  ip?: string;
  userAgent?: string;
}

export const hashPassword = (pw: string) => argon2.hash(pw, { type: argon2.argon2id });

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly business: BusinessService,
    private readonly numbering: NumberingService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async registerCustomer(input: RegisterInput, client: ClientInfo) {
    const businessId = await this.business.defaultBusinessId();
    const dupes = await this.prisma.user.findFirst({
      where: { businessId, OR: [{ email: input.email }, { mobile: input.mobile }] },
      select: { email: true },
    });
    const custDupe = await this.prisma.customer.findFirst({
      where: { businessId, OR: [{ email: input.email }, { mobile: input.mobile }] },
      select: { id: true, userId: true, email: true, mobile: true },
    });
    if (dupes || custDupe?.userId) {
      throw conflict('An account with this email or mobile number already exists. Please log in or reset your password.');
    }
    const passwordHash = await hashPassword(input.password);
    const customerRole = await this.prisma.role.findUniqueOrThrow({ where: { businessId_key: { businessId, key: 'CUSTOMER' } } });

    const user = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          businessId,
          kind: 'CUSTOMER',
          name: input.name,
          email: input.email,
          mobile: input.mobile,
          passwordHash,
          roles: { create: { roleId: customerRole.id } },
        },
      });
      const profile = {
        name: input.name,
        mobile: input.mobile,
        email: input.email,
        address: input.address ?? '',
        island: input.island,
        customerType: input.customerType,
        companyName: input.customerType === 'COMPANY' ? input.companyName ?? null : null,
      };
      // A walk-in customer record created earlier by staff (same mobile/email) is linked, not duplicated.
      const customer = custDupe
        ? await tx.customer.update({ where: { id: custDupe.id }, data: { ...profile, userId: user.id } })
        : await tx.customer.create({
            data: { businessId, code: await this.numbering.next(businessId, 'CUS', tx), userId: user.id, ...profile },
          });
      await this.audit.log({ id: user.id, businessId, ...client }, { action: 'customer.register', entityType: 'Customer', entityId: customer.id, after: profile }, tx);
      return { ...user, customerId: customer.id, customerCode: customer.code };
    });

    await this.notifications.emit({
      businessId,
      event: 'account.registered',
      customerId: user.customerId,
      vars: { customerName: user.name, customerCode: user.customerCode },
      link: '/portal',
    });
    return this.issueTokens(user.id, businessId, 'CUSTOMER', client);
  }

  async login(input: LoginInput, client: ClientInfo) {
    const businessId = await this.business.defaultBusinessId();
    const id = input.identifier.trim().toLowerCase();
    const mobile = id.replace(/[\s-]/g, '');
    const user = await this.prisma.user.findFirst({
      where: { businessId, OR: [{ email: id }, { mobile }] },
    });
    const fail = new UnauthorizedException({ message: 'Incorrect login details' });
    if (!user) {
      // Same work factor as a real check to avoid user enumeration by timing.
      await argon2.hash(input.password).catch(() => undefined);
      throw fail;
    }
    if (user.status !== 'ACTIVE') throw new UnauthorizedException({ message: 'This account is disabled. Please contact the workshop.' });
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new UnauthorizedException({ message: `Too many attempts. Try again after ${LOCK_MINUTES} minutes or reset your password.` });
    }
    const ok = await argon2.verify(user.passwordHash, input.password).catch(() => false);
    if (!ok) {
      const failed = user.failedLogins + 1;
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          failedLogins: failed >= MAX_FAILED ? 0 : failed,
          lockedUntil: failed >= MAX_FAILED ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null,
        },
      });
      await this.audit.log({ id: user.id, businessId, ...client }, { action: 'auth.login_failed', entityType: 'User', entityId: user.id });
      throw fail;
    }
    await this.prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() } });
    await this.audit.log({ id: user.id, businessId, ...client }, { action: 'auth.login', entityType: 'User', entityId: user.id });
    return this.issueTokens(user.id, businessId, user.kind, client);
  }

  async issueTokens(userId: string, businessId: string, kind: 'STAFF' | 'CUSTOMER', client: ClientInfo, familyId: string = randomUUID()) {
    const refreshToken = randomToken(48);
    await this.prisma.refreshToken.create({
      data: {
        userId,
        familyId,
        tokenHash: sha256(refreshToken),
        expiresAt: new Date(Date.now() + config().REFRESH_TOKEN_TTL_DAYS * 86_400_000),
        ip: client.ip,
        userAgent: client.userAgent?.slice(0, 300),
      },
    });
    const accessToken = await signAccessToken({ sub: userId, bid: businessId, kind });
    return { accessToken, refreshToken, userId, kind };
  }

  /** Rotates the refresh token. Re-use of an old token revokes the whole token family (theft detection). */
  async refresh(token: string | undefined, client: ClientInfo) {
    if (!token) throw new UnauthorizedException({ message: 'Session expired. Please log in again.' });
    const row = await this.prisma.refreshToken.findUnique({ where: { tokenHash: sha256(token) }, include: { user: true } });
    const expired = new UnauthorizedException({ message: 'Session expired. Please log in again.' });
    if (!row) throw expired;
    if (row.revokedAt || row.replacedAt) {
      await this.prisma.refreshToken.updateMany({ where: { familyId: row.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
      await this.audit.log({ id: row.userId, businessId: row.user.businessId, ...client }, { action: 'auth.refresh_reuse_detected', entityType: 'User', entityId: row.userId });
      throw expired;
    }
    if (row.expiresAt < new Date() || row.user.status !== 'ACTIVE') throw expired;
    const claimed = await this.prisma.refreshToken.updateMany({ where: { id: row.id, replacedAt: null }, data: { replacedAt: new Date() } });
    if (claimed.count === 0) throw expired;
    return this.issueTokens(row.userId, row.user.businessId, row.user.kind, client, row.familyId);
  }

  async logout(token: string | undefined) {
    if (!token) return;
    const row = await this.prisma.refreshToken.findUnique({ where: { tokenHash: sha256(token) } });
    if (row) await this.prisma.refreshToken.updateMany({ where: { familyId: row.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
  }

  async forgotPassword(email: string) {
    const businessId = await this.business.defaultBusinessId();
    const user = await this.prisma.user.findUnique({ where: { businessId_email: { businessId, email } } });
    // Always respond the same way so the endpoint cannot be used to discover accounts.
    if (!user || user.status !== 'ACTIVE') return;
    const token = randomToken(32);
    await this.prisma.passwordResetToken.create({
      data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 60 * 60_000) },
    });
    const customer = await this.prisma.customer.findUnique({ where: { userId: user.id }, select: { id: true } });
    await this.notifications.emit({
      businessId,
      event: 'account.password_reset',
      customerId: customer?.id,
      userId: user.id,
      channels: ['EMAIL'],
      recipientEmail: user.email,
      vars: { name: user.name, resetLink: `${config().PUBLIC_WEB_URL}/reset-password?token=${token}` },
    });
    return config().NODE_ENV === 'test' ? token : undefined;
  }

  async resetPassword(token: string, password: string, client: ClientInfo) {
    const row = await this.prisma.passwordResetToken.findUnique({ where: { tokenHash: sha256(token) }, include: { user: true } });
    if (!row || row.usedAt || row.expiresAt < new Date()) throw badRequest('This reset link is invalid or has expired. Please request a new one.');
    const passwordHash = await hashPassword(password);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: row.userId }, data: { passwordHash, failedLogins: 0, lockedUntil: null } }),
      this.prisma.passwordResetToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
      this.prisma.refreshToken.updateMany({ where: { userId: row.userId, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
    await this.audit.log({ id: row.userId, businessId: row.user.businessId, ...client }, { action: 'auth.password_reset', entityType: 'User', entityId: row.userId });
  }

  async changePassword(userId: string, current: string, next: string, client: ClientInfo) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await argon2.verify(user.passwordHash, current).catch(() => false))) {
      throw badRequest('Your current password is incorrect');
    }
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(next) } });
    await this.audit.log({ id: userId, businessId: user.businessId, ...client }, { action: 'auth.password_changed', entityType: 'User', entityId: userId });
  }
}
