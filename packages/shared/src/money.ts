/**
 * Money is always an integer number of minor units (laari for MVR, cents for USD).
 * All financial totals are calculated with these helpers on the backend.
 */

export type LineKind = 'LABOUR' | 'PART' | 'CONSUMABLE' | 'TRANSPORT' | 'OTHER';

export interface LineInput {
  kind: LineKind;
  /** Quantity, up to 3 decimals (e.g. 1.5 hours, 0.25 litres). */
  quantity: number;
  /** Unit price in minor units, tax exclusive. */
  unitPrice: number;
  /** Per-line discount in minor units. */
  discount?: number;
  /** Whether the configured tax applies to this line. */
  taxable?: boolean;
}

export interface TotalsInput {
  lines: LineInput[];
  /** Document-level discount in minor units (applied before tax, pro rata to taxable lines). */
  discount?: number;
  /** Tax rate in basis points (800 = 8%). */
  taxRateBps: number;
  /** If true, unit prices already include tax. */
  pricesIncludeTax?: boolean;
}

export interface LineTotal {
  gross: number;
  discount: number;
  net: number;
}

export interface Totals {
  lines: LineTotal[];
  labourTotal: number;
  partsTotal: number;
  otherTotal: number;
  subtotal: number;
  discountTotal: number;
  taxableAmount: number;
  taxTotal: number;
  total: number;
}

/** Round half away from zero to an integer. */
export function roundMinor(value: number): number {
  return Math.sign(value) * Math.round(Math.abs(value) + Number.EPSILON * 10);
}

export function lineGross(quantity: number, unitPrice: number): number {
  // quantity has at most 3 decimals: scale to avoid binary float drift.
  const q = Math.round(quantity * 1000);
  return roundMinor((q * unitPrice) / 1000);
}

export function calculateTotals(input: TotalsInput): Totals {
  if (!Number.isInteger(input.taxRateBps) || input.taxRateBps < 0) throw new Error('Invalid tax rate');
  const lines: LineTotal[] = input.lines.map((l) => {
    if (!Number.isInteger(l.unitPrice) || l.unitPrice < 0) throw new Error('Unit price must be a non-negative integer');
    if (!(l.quantity > 0)) throw new Error('Quantity must be positive');
    const gross = lineGross(l.quantity, l.unitPrice);
    const discount = Math.min(l.discount ?? 0, gross);
    if (discount < 0) throw new Error('Discount cannot be negative');
    return { gross, discount, net: gross - discount };
  });

  const sumBy = (pred: (k: LineKind) => boolean) =>
    lines.reduce((s, l, i) => (pred(input.lines[i]!.kind) ? s + l.net : s), 0);
  const labourTotal = sumBy((k) => k === 'LABOUR');
  const partsTotal = sumBy((k) => k === 'PART' || k === 'CONSUMABLE');
  const otherTotal = sumBy((k) => k === 'TRANSPORT' || k === 'OTHER');
  const netSum = labourTotal + partsTotal + otherTotal;
  const subtotal = lines.reduce((s, l) => s + l.gross, 0);

  const docDiscount = Math.min(Math.max(input.discount ?? 0, 0), netSum);
  const taxableNet = lines.reduce((s, l, i) => (input.lines[i]!.taxable !== false ? s + l.net : s), 0);
  // Allocate document discount pro rata to the taxable share.
  const taxableDiscount = netSum === 0 ? 0 : roundMinor((docDiscount * taxableNet) / netSum);
  const taxableAmount = taxableNet - taxableDiscount;
  const afterDiscount = netSum - docDiscount;

  let taxTotal: number;
  let total: number;
  if (input.pricesIncludeTax) {
    taxTotal = roundMinor((taxableAmount * input.taxRateBps) / (10000 + input.taxRateBps));
    total = afterDiscount;
  } else {
    taxTotal = roundMinor((taxableAmount * input.taxRateBps) / 10000);
    total = afterDiscount + taxTotal;
  }
  const discountTotal = lines.reduce((s, l) => s + l.discount, 0) + docDiscount;
  return { lines, labourTotal, partsTotal, otherTotal, subtotal, discountTotal, taxableAmount, taxTotal, total };
}

export interface BalanceInput {
  total: number;
  payments: number[];
  refunds: number[];
  cancelled?: boolean;
}

export function invoiceBalance({ total, payments, refunds, cancelled }: BalanceInput) {
  const paid = payments.reduce((a, b) => a + b, 0);
  const refunded = refunds.reduce((a, b) => a + b, 0);
  const netPaid = paid - refunded;
  const balance = total - netPaid;
  let status: 'UNPAID' | 'PARTIALLY_PAID' | 'PAID' | 'REFUNDED' | 'CANCELLED';
  if (cancelled) status = 'CANCELLED';
  else if (refunded > 0 && netPaid <= 0) status = 'REFUNDED';
  else if (netPaid <= 0) status = 'UNPAID';
  else if (netPaid < total) status = 'PARTIALLY_PAID';
  else status = 'PAID';
  return { paid, refunded, netPaid, balance, status };
}

/** Convert a decimal amount typed by a user ("150.50") to minor units. */
export function toMinor(amount: number | string, decimals = 2): number {
  const n = typeof amount === 'string' ? Number(amount.replace(/,/g, '')) : amount;
  if (!Number.isFinite(n)) throw new Error('Invalid amount');
  return roundMinor(n * 10 ** decimals);
}

export function fromMinor(minor: number, decimals = 2): number {
  return minor / 10 ** decimals;
}

export function formatMoney(minor: number, currency = 'MVR', decimals = 2): string {
  const v = fromMinor(minor, decimals);
  const s = v.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return `${currency} ${s}`;
}
