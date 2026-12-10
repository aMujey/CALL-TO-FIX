import {
  ArgumentsHost,
  BadRequestException,
  Catch,
  createParamDecorator,
  ExceptionFilter,
  ExecutionContext,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Logger,
  NotFoundException,
  PipeTransform,
  SetMetadata,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ZodError, type ZodType } from 'zod';
import type { PermissionKey } from '@ctf/shared';
import type { RequestUser } from './request-user.js';

// ── Decorators ──────────────────────────────────────────────

export const IS_PUBLIC = 'isPublic';
/** Endpoint needs no login. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

export const PERMS = 'permissions';
/** Staff endpoint requiring ALL listed permissions. */
export const RequirePermissions = (...p: PermissionKey[]) => SetMetadata(PERMS, p);

export const ANY_PERMS = 'anyPermissions';
/** Staff endpoint requiring AT LEAST ONE of the listed permissions. */
export const RequireAnyPermission = (...p: PermissionKey[]) => SetMetadata(ANY_PERMS, p);

export const KIND = 'userKind';
/** Restrict an endpoint to customers or staff. */
export const CustomerOnly = () => SetMetadata(KIND, 'CUSTOMER');
export const StaffOnly = () => SetMetadata(KIND, 'STAFF');

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): RequestUser => {
  return ctx.switchToHttp().getRequest<Request & { user: RequestUser }>().user;
});

// ── Validation ──────────────────────────────────────────────

export class ZodPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}
  transform(value: unknown): T {
    const r = this.schema.safeParse(value ?? {});
    if (!r.success) throw zodToHttp(r.error);
    return r.data;
  }
}

export function zodToHttp(err: ZodError) {
  const fieldErrors: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.join('.') || '_';
    if (!fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  return new BadRequestException({ message: 'Please check the highlighted fields', fieldErrors });
}

export function validationError(fieldErrors: Record<string, string>, message = 'Please check the highlighted fields') {
  return new BadRequestException({ message, fieldErrors });
}

export const notFound = (what = 'Record') => new NotFoundException({ message: `${what} not found` });
export const forbidden = (message = 'You do not have permission to do this') => new ForbiddenException({ message });
export const conflict = (message: string) => new HttpException({ message }, HttpStatus.CONFLICT);
export const badRequest = (message: string) => new BadRequestException({ message });

// ── Pagination ──────────────────────────────────────────────

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
}

export function paged<T>(items: T[], total: number, page: number, pageSize: number): Page<T> {
  return { items, total, page, pageSize, pages: Math.max(1, Math.ceil(total / pageSize)) };
}

export const skipTake = (page: number, pageSize: number) => ({ skip: (page - 1) * pageSize, take: pageSize });

// ── Error filter ────────────────────────────────────────────

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('HTTP');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    if (exception instanceof ZodError) {
      const e = zodToHttp(exception);
      return res.status(400).json(e.getResponse());
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      if (status === 429) {
        return res.status(429).json({ statusCode: 429, message: 'Too many attempts. Please wait a minute and try again.' });
      }
      const body = exception.getResponse();
      const payload = typeof body === 'string' ? { message: body } : body;
      return res.status(status).json({ statusCode: status, ...(payload as object) });
    }
    const code = (exception as { code?: string })?.code;
    if (code === 'P2002') {
      return res.status(409).json({ statusCode: 409, message: 'A record with these details already exists' });
    }
    if (code === 'P2025') {
      return res.status(404).json({ statusCode: 404, message: 'Record not found' });
    }
    // Postgres exclusion / check constraint violations
    const msg = String((exception as Error)?.message ?? '');
    if (msg.includes('appointment_no_overlap') || code === '23P01') {
      return res.status(409).json({ statusCode: 409, message: 'That time slot has just been taken. Please choose another.' });
    }
    if (msg.includes('inventory_stock_non_negative')) {
      return res.status(409).json({ statusCode: 409, message: 'Not enough stock available' });
    }
    this.logger.error(`${req.method} ${req.url}: ${(exception as Error)?.stack ?? exception}`);
    return res.status(500).json({ statusCode: 500, message: 'Something went wrong. Please try again.' });
  }
}
