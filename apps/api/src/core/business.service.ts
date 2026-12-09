import { Injectable } from '@nestjs/common';
import { config } from './config.js';
import { PrismaService } from './prisma.service.js';

/**
 * Resolves the business (tenant). Release 1 serves one business, chosen by
 * DEFAULT_BUSINESS_SLUG. Authenticated requests always use the business stored
 * on the user, so adding tenants later only changes how *public* requests resolve.
 */
@Injectable()
export class BusinessService {
  private defaultId?: string;
  constructor(private readonly prisma: PrismaService) {}

  async defaultBusinessId(): Promise<string> {
    if (this.defaultId) return this.defaultId;
    const b = await this.prisma.business.findUnique({ where: { slug: config().DEFAULT_BUSINESS_SLUG } });
    if (!b) throw new Error(`Business "${config().DEFAULT_BUSINESS_SLUG}" not found. Run the seed script.`);
    this.defaultId = b.id;
    return b.id;
  }

  async get(businessId: string) {
    return this.prisma.business.findUniqueOrThrow({ where: { id: businessId } });
  }

  async setting<T>(businessId: string, key: string, fallback: T): Promise<T> {
    const s = await this.prisma.setting.findUnique({ where: { businessId_key: { businessId, key } } });
    return (s?.value as T) ?? fallback;
  }
}
