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
    // The increment and the read must share one connection, so always run inside a transaction.
    if (tx === this.prisma) return this.prisma.$transaction((t) => this.next(businessId, key, t, now));
    await tx.$executeRaw`
      INSERT INTO \`NumberSequence\` (\`businessId\`, \`key\`, \`year\`, \`value\`)
      VALUES (${businessId}, ${key}, ${year}, 1)
      ON DUPLICATE KEY UPDATE \`value\` = \`value\` + 1`;
    // Our update holds the row lock until commit, so this reads our own number.
    const rows = await tx.$queryRaw<{ value: number }[]>`
      SELECT \`value\` FROM \`NumberSequence\` WHERE \`businessId\` = ${businessId} AND \`key\` = ${key} AND \`year\` = ${year}`;
    const n = String(rows[0]!.value).padStart(5, '0');
    return yearly ? `${key}-${year}-${n}` : `${key}-${n}`;
  }
}
