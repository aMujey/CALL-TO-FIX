import { Injectable, Logger } from '@nestjs/common';
import type { NotificationChannel, Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../core/prisma.service.js';
import { config } from '../../core/config.js';
import { DEFAULT_TEMPLATES, render } from './templates.js';

export interface EmitInput {
  businessId: string;
  event: string;
  customerId?: string | null;
  /** Notify one specific user (e.g. a technician). */
  userId?: string | null;
  vars: Record<string, unknown>;
  link?: string;
  /** Limit channels (defaults to every active template channel). */
  channels?: NotificationChannel[];
  recipientEmail?: string;
  /** Deduplicate: skip if a notification with this key already exists. */
  dedupeKey?: string;
}

/**
 * Central notification engine. Creates one Notification row per channel/recipient.
 * In-app rows are immediately DELIVERED; email/WhatsApp rows are PENDING and sent by the dispatcher.
 * Never throws: a failed notification must not break the business operation that triggered it.
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger('Notifications');
  constructor(private readonly prisma: PrismaService) {}

  async emit(input: EmitInput): Promise<void> {
    try {
      await this.emitUnsafe(input);
    } catch (e) {
      this.logger.error(`emit ${input.event} failed: ${(e as Error).message}`);
    }
  }

  private async emitUnsafe(input: EmitInput) {
    const def = DEFAULT_TEMPLATES.find((t) => t.event === input.event);
    const business = await this.prisma.business.findUniqueOrThrow({ where: { id: input.businessId } });
    const templates = await this.prisma.notificationTemplate.findMany({
      where: { businessId: input.businessId, event: input.event, isActive: true },
    });
    const vars = { businessName: business.name, link: input.link ? `${config().PUBLIC_WEB_URL}${input.link}` : '', ...input.vars };
    const data = input.dedupeKey ? { dedupeKey: input.dedupeKey } : undefined;
    if (input.dedupeKey) {
      const exists = await this.prisma.notification.findFirst({
        where: { businessId: input.businessId, event: input.event, data: { path: ['dedupeKey'], equals: input.dedupeKey } },
        select: { id: true },
      });
      if (exists) return;
    }

    const tplFor = (channel: NotificationChannel) => {
      const t = templates.find((x) => x.channel === channel);
      if (t) return t;
      // Fallback to built-in defaults for in-app/email if the business has not customised them.
      if (def && (channel === 'IN_APP' || channel === 'EMAIL')) return { subject: def.subject, body: def.body, providerTemplate: null };
      return null;
    };
    const allowed = (c: NotificationChannel) => !input.channels || input.channels.includes(c);
    const rows: Prisma.NotificationCreateManyInput[] = [];

    // Staff audience: in-app to every active staff user holding the permission.
    if (def?.staffPermission) {
      const staff = await this.prisma.user.findMany({
        where: {
          businessId: input.businessId,
          kind: 'STAFF',
          status: 'ACTIVE',
          roles: { some: { role: { permissions: { some: { permissionKey: def.staffPermission } } } } },
        },
        select: { id: true },
      });
      const t = tplFor('IN_APP');
      if (t) {
        for (const s of staff) {
          rows.push({
            businessId: input.businessId, userId: s.id, audience: 'STAFF', event: input.event, channel: 'IN_APP',
            subject: render(t.subject, vars), body: render(t.body, vars), link: input.link, status: 'DELIVERED',
            sentAt: new Date(), deliveredAt: new Date(), data,
          });
        }
      }
    }

    if (input.userId && !input.customerId) {
      const t = tplFor('IN_APP');
      if (t && allowed('IN_APP')) {
        rows.push({
          businessId: input.businessId, userId: input.userId, audience: 'STAFF', event: input.event, channel: 'IN_APP',
          subject: render(t.subject, vars), body: render(t.body, vars), link: input.link, status: 'DELIVERED',
          sentAt: new Date(), deliveredAt: new Date(), data,
        });
      }
    }

    if (input.customerId) {
      const c = await this.prisma.customer.findUnique({ where: { id: input.customerId } });
      if (c) {
        for (const channel of ['IN_APP', 'EMAIL', 'WHATSAPP'] as NotificationChannel[]) {
          if (!allowed(channel)) continue;
          const t = tplFor(channel);
          if (!t) continue;
          const email = input.recipientEmail ?? c.email ?? '';
          if (channel === 'IN_APP' && !c.userId) continue;
          if (channel === 'EMAIL' && !email) continue;
          if (channel === 'WHATSAPP' && !c.mobile) continue;
          rows.push({
            businessId: input.businessId,
            customerId: c.id,
            userId: channel === 'IN_APP' ? c.userId : null,
            audience: 'CUSTOMER',
            event: input.event,
            channel,
            recipient: channel === 'EMAIL' ? email : channel === 'WHATSAPP' ? c.mobile : '',
            subject: render(t.subject, vars),
            body: render(t.body, vars),
            link: input.link,
            data: { ...(data ?? {}), vars: vars as never, providerTemplate: t.providerTemplate ?? null } as never,
            status: channel === 'IN_APP' ? 'DELIVERED' : 'PENDING',
            sentAt: channel === 'IN_APP' ? new Date() : null,
            deliveredAt: channel === 'IN_APP' ? new Date() : null,
          });
        }
      }
    } else if (input.recipientEmail && allowed('EMAIL')) {
      const t = tplFor('EMAIL');
      if (t) {
        rows.push({
          businessId: input.businessId, userId: input.userId ?? null, audience: 'STAFF', event: input.event, channel: 'EMAIL',
          recipient: input.recipientEmail, subject: render(t.subject, vars), body: render(t.body, vars), link: input.link, status: 'PENDING', data,
        });
      }
    }

    if (rows.length) await this.prisma.notification.createMany({ data: rows });
  }

  async listForUser(userId: string, page = 1, pageSize = 20) {
    const where = { userId, channel: 'IN_APP' as const };
    const [items, total, unread] = await Promise.all([
      this.prisma.notification.findMany({
        where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize,
        select: { id: true, event: true, subject: true, body: true, link: true, readAt: true, createdAt: true },
      }),
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({ where: { ...where, readAt: null } }),
    ]);
    return { items, total, unread, page, pageSize, pages: Math.max(1, Math.ceil(total / pageSize)) };
  }

  async markRead(userId: string, ids: string[] | 'all') {
    await this.prisma.notification.updateMany({
      where: { userId, channel: 'IN_APP', readAt: null, ...(ids === 'all' ? {} : { id: { in: ids } }) },
      data: { readAt: new Date(), status: 'READ' },
    });
  }
}
