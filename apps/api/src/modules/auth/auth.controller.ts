import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  type LoginInput,
  type RegisterInput,
} from '@ctf/shared';
import { z } from 'zod';
import { CurrentUser, Public, ZodPipe } from '../../common/http.js';
import type { RequestUser } from '../../common/request-user.js';
import { config } from '../../core/config.js';
import { PrismaService } from '../../core/prisma.service.js';
import { AuthService, type ClientInfo } from './auth.service.js';
import { clearAuthCookies, REFRESH_COOKIE, setAuthCookies } from './tokens.js';

const authLimit = () => ({ default: { limit: config().AUTH_RATE_LIMIT_PER_MIN, ttl: 60_000 } });
const client = (req: Request): ClientInfo => ({ ip: req.ip, userAgent: req.headers['user-agent'] });
/** Mobile apps send X-Client: mobile and receive tokens in the body instead of cookies. */
const isMobile = (req: Request) => req.headers['x-client'] === 'mobile';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly prisma: PrismaService,
  ) {}

  private respond(req: Request, res: Response, t: { accessToken: string; refreshToken: string; userId: string; kind: string }) {
    if (isMobile(req)) return { accessToken: t.accessToken, refreshToken: t.refreshToken, userId: t.userId, kind: t.kind };
    setAuthCookies(res, t.accessToken, t.refreshToken);
    return { userId: t.userId, kind: t.kind };
  }

  @Public()
  @Throttle(authLimit())
  @Post('register')
  async register(@Body(new ZodPipe(registerSchema)) body: RegisterInput, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(req, res, await this.auth.registerCustomer(body, client(req)));
  }

  @Public()
  @Throttle(authLimit())
  @HttpCode(200)
  @Post('login')
  async login(@Body(new ZodPipe(loginSchema)) body: LoginInput, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.respond(req, res, await this.auth.login(body, client(req)));
  }

  @Public()
  @HttpCode(200)
  @Post('refresh')
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response, @Body() body: { refreshToken?: string }) {
    const token = isMobile(req) ? body?.refreshToken : (req.cookies as Record<string, string>)?.[REFRESH_COOKIE];
    try {
      return this.respond(req, res, await this.auth.refresh(token, client(req)));
    } catch (e) {
      clearAuthCookies(res);
      throw e;
    }
  }

  @Public()
  @HttpCode(200)
  @Post('logout')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response, @Body() body: { refreshToken?: string }) {
    const token = isMobile(req) ? body?.refreshToken : (req.cookies as Record<string, string>)?.[REFRESH_COOKIE];
    await this.auth.logout(token);
    clearAuthCookies(res);
    return { ok: true };
  }

  @Public()
  @Throttle(authLimit())
  @HttpCode(200)
  @Post('forgot-password')
  async forgot(@Body(new ZodPipe(forgotPasswordSchema)) body: { email: string }) {
    const token = await this.auth.forgotPassword(body.email);
    return { ok: true, message: 'If an account exists for this email, a reset link has been sent.', ...(token ? { testToken: token } : {}) };
  }

  @Public()
  @Throttle(authLimit())
  @HttpCode(200)
  @Post('reset-password')
  async reset(@Body(new ZodPipe(resetPasswordSchema)) body: z.infer<typeof resetPasswordSchema>, @Req() req: Request) {
    await this.auth.resetPassword(body.token, body.password, client(req));
    return { ok: true };
  }

  @HttpCode(200)
  @Post('change-password')
  async change(@CurrentUser() user: RequestUser, @Body(new ZodPipe(changePasswordSchema)) body: z.infer<typeof changePasswordSchema>, @Req() req: Request) {
    await this.auth.changePassword(user.id, body.currentPassword, body.newPassword, client(req));
    return { ok: true };
  }

  @Get('me')
  async me(@CurrentUser() user: RequestUser) {
    const business = await this.prisma.business.findUniqueOrThrow({
      where: { id: user.businessId },
      select: { id: true, name: true, currency: true, timezone: true, logoUrl: true },
    });
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      kind: user.kind,
      roles: user.roles,
      permissions: [...user.permissions],
      customerId: user.customerId,
      technicianId: user.technicianId,
      business,
    };
  }
}
