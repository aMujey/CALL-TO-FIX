import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { PermissionKey } from '@ctf/shared';
import { ANY_PERMS, forbidden, IS_PUBLIC, KIND, PERMS } from '../../common/http.js';
import type { RequestUser } from '../../common/request-user.js';
import { config } from '../../core/config.js';
import { PrismaService } from '../../core/prisma.service.js';
import { ACCESS_COOKIE, verifyAccessToken } from './tokens.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Global guard:
 *  1. Authenticates via Bearer token (mobile/API clients) or httpOnly cookie (browser).
 *  2. CSRF: cookie-authenticated unsafe requests must come from an allowed Origin.
 *  3. Enforces @CustomerOnly/@StaffOnly and @RequirePermissions.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<Request & { user?: RequestUser }>();
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()]);

    const header = req.headers.authorization;
    const bearer = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
    const cookie = (req.cookies as Record<string, string> | undefined)?.[ACCESS_COOKIE];
    const token = bearer ?? cookie;

    if (!bearer && !SAFE_METHODS.has(req.method)) this.checkOrigin(req);

    if (token) {
      const payload = await verifyAccessToken(token);
      if (payload) req.user = (await this.loadUser(payload.sub, payload.bid, req)) ?? undefined;
    }

    if (isPublic) return true;
    if (!req.user) throw new UnauthorizedException({ message: 'Please log in to continue' });

    const kind = this.reflector.getAllAndOverride<string>(KIND, [ctx.getHandler(), ctx.getClass()]);
    if (kind && req.user.kind !== kind) throw forbidden();

    const all = this.reflector.getAllAndOverride<PermissionKey[]>(PERMS, [ctx.getHandler(), ctx.getClass()]);
    if (all?.length) {
      if (req.user.kind !== 'STAFF' || !all.every((p) => req.user!.permissions.has(p))) throw forbidden();
    }
    const any = this.reflector.getAllAndOverride<PermissionKey[]>(ANY_PERMS, [ctx.getHandler(), ctx.getClass()]);
    if (any?.length) {
      if (req.user.kind !== 'STAFF' || !any.some((p) => req.user!.permissions.has(p))) throw forbidden();
    }
    return true;
  }

  private checkOrigin(req: Request) {
    const allowed = config().WEB_ORIGINS.split(',').map((s) => s.trim());
    const origin = req.headers.origin ?? (req.headers.referer ? new URL(req.headers.referer).origin : undefined);
    // Requests with neither header come from non-browser clients, which cannot carry a victim's cookies by CSRF.
    if (origin && !allowed.includes(origin)) throw forbidden('Request origin not allowed');
  }

  async loadUser(userId: string, businessId: string, req?: Request): Promise<RequestUser | null> {
    const u = await this.prisma.user.findFirst({
      where: { id: userId, businessId, status: 'ACTIVE' },
      include: {
        roles: { include: { role: { include: { permissions: true } } } },
        customer: { select: { id: true } },
        technician: { select: { id: true, isActive: true } },
      },
    });
    if (!u) return null;
    const permissions = new Set<PermissionKey>();
    for (const ur of u.roles) for (const rp of ur.role.permissions) permissions.add(rp.permissionKey as PermissionKey);
    return {
      id: u.id,
      businessId: u.businessId,
      kind: u.kind,
      name: u.name,
      email: u.email,
      roles: u.roles.map((r) => r.role.key),
      permissions: u.kind === 'STAFF' ? permissions : new Set(),
      customerId: u.customer?.id ?? null,
      technicianId: u.technician?.isActive ? u.technician.id : null,
      ip: req?.ip,
      userAgent: req?.headers['user-agent'],
    };
  }
}
