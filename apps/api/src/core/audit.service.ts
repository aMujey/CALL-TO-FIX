import { Injectable, Logger } from '@nestjs/common';
import { PrismaService, type Tx } from './prisma.service.js';
import type { RequestUser } from '../common/request-user.js';

export interface AuditEntry {
  action: string;
  entityType: string;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
}

const REDACT = new Set(['passwordHash', 'password', 'tokenHash', 'token']);

function clean(value: unknown): unknown {
  if (value === undefined) return undefined;
  return JSON.parse(
    JSON.stringify(value, (k, v) => (REDACT.has(k) ? '[redacted]' : typeof v === 'bigint' ? v.toString() : v)),
  );
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger('Audit');
  constructor(private readonly prisma: PrismaService) {}

  async log(user: Pick<RequestUser, 'id' | 'businessId' | 'ip' | 'userAgent'> | null, entry: AuditEntry, tx: Tx = this.prisma) {
    try {
      await tx.auditLog.create({
        data: {
          businessId: user?.businessId ?? null,
          userId: user?.id ?? null,
          action: entry.action,
          entityType: entry.entityType,
          entityId: entry.entityId ?? null,
          before: clean(entry.before) as never,
          after: clean(entry.after) as never,
          ip: user?.ip ?? null,
          userAgent: user?.userAgent?.slice(0, 300) ?? null,
        },
      });
    } catch (e) {
      // Inside a transaction we must propagate so the operation is not committed without its audit record.
      if (tx !== this.prisma) throw e;
      this.logger.error(`Failed to write audit log: ${(e as Error).message}`);
    }
  }

  async statusChange(
    user: Pick<RequestUser, 'id' | 'businessId'> | null,
    businessId: string,
    entityType: string,
    entityId: string,
    fromStatus: string | null,
    toStatus: string,
    note = '',
    tx: Tx = this.prisma,
  ) {
    await tx.statusHistory.create({
      data: { businessId, entityType, entityId, fromStatus, toStatus, changedById: user?.id ?? null, note },
    });
  }
}
