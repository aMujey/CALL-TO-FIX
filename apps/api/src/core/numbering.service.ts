import { Injectable } from '@nestjs/common';
import { PrismaService, type Tx } from './prisma.service.js';

export type NumberKey = 'CUS' | 'EQ' | 'SR' | 'AP' | 'JC' | 'QT' | 'INV' | 'RCPT' | 'PO' | 'TEC';

const YEARLY: Record<NumberKey, boolean> = {
  CUS: false, EQ: false, TEC: false, SR: true, AP: true, JC: true, QT: true, INV: true, RCPT: true, PO: true,
};

/**
 * Gap-free document numbers (SR-2026-00001). Uses an atomic upsert so concurrent
 * requests never get the same number. Call inside the same transaction that
 * creates the record so a rollback does not burn a number.
 */
@Injectable()
export class NumberingService {
  constructor(private readonly prisma: PrismaService) {}

  async next(businessId: string, key: NumberKey, tx: Tx = this.prisma, now = new Date()): Promise<string> {
    const yearly = YEARLY[key];
    const year = yearly ? now.getUTCFullYear() : 0;
    const rows = await tx.$queryRaw<{ value: number }[]>`
      INSERT INTO "NumberSequence" ("businessId", "key", "year", "value")
      VALUES (${businessId}::uuid, ${key}, ${year}, 1)
      ON CONFLICT ("businessId", "key", "year") DO UPDATE SET "value" = "NumberSequence"."value" + 1
      RETURNING "value"`;
    const n = String(rows[0]!.value).padStart(5, '0');
    return yearly ? `${key}-${year}-${n}` : `${key}-${n}`;
  }
}
