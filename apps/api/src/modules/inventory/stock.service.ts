import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { conflict, notFound } from '../../common/http.js';
import type { RequestUser } from '../../common/request-user.js';
import type { StockTransactionType } from '../../generated/prisma/client.js';
import type { Tx } from '../../core/prisma.service.js';

/** A quantity with at most 3 decimals (e.g. 1.5 litres). */
export const qtySchema = z
  .number()
  .positive('Quantity must be more than 0')
  .max(1_000_000)
  .refine((q) => Math.abs(Math.round(q * 1000) - q * 1000) < 1e-6, 'At most 3 decimals');

export const num = (d: unknown) => Number(d ?? 0);

export interface StockMoveInput {
  inventoryItemId: string;
  type: StockTransactionType;
  /** Signed: positive adds stock, negative removes it. */
  quantity: number;
  unitCost?: number;
  jobCardId?: string | null;
  purchaseId?: string | null;
  reference?: string;
  reason?: string;
}

/**
 * The only place stock levels change. Every change writes an append-only
 * StockTransaction with the running balance, inside the caller's transaction.
 * The update is a single atomic statement so concurrent issues cannot oversell.
 */
@Injectable()
export class StockService {
  async move(tx: Tx, user: Pick<RequestUser, 'id' | 'businessId'>, m: StockMoveInput) {
    const q = Math.round(m.quantity * 1000) / 1000;
    if (q === 0) throw conflict('Quantity cannot be zero');
    const delta = q.toFixed(3);
    const changed = await tx.$executeRaw`
      UPDATE \`InventoryItem\` SET \`currentStock\` = \`currentStock\` + CAST(${delta} AS DECIMAL(12,3)), \`updatedAt\` = UTC_TIMESTAMP(3)
      WHERE id = ${m.inventoryItemId} AND \`businessId\` = ${user.businessId} AND \`currentStock\` + CAST(${delta} AS DECIMAL(12,3)) >= 0`;
    // The UPDATE holds the row lock until commit, so this reads our own new balance.
    const rows = changed
      ? await tx.$queryRaw<{ currentStock: string }[]>`SELECT CAST(\`currentStock\` AS CHAR) AS currentStock FROM \`InventoryItem\` WHERE id = ${m.inventoryItemId}`
      : [];
    if (!rows.length) {
      const item = await tx.inventoryItem.findFirst({ where: { id: m.inventoryItemId, businessId: user.businessId } });
      if (!item) throw notFound('Inventory item');
      throw conflict(`Not enough stock of ${item.description}: ${num(item.currentStock)} ${item.unit} available`);
    }
    return tx.stockTransaction.create({
      data: {
        businessId: user.businessId, inventoryItemId: m.inventoryItemId, type: m.type, quantity: q, unitCost: m.unitCost ?? 0,
        balanceAfter: rows[0]!.currentStock, jobCardId: m.jobCardId ?? null, purchaseId: m.purchaseId ?? null,
        reference: m.reference ?? '', reason: m.reason ?? '', createdById: user.id,
      },
    });
  }
}
