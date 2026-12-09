import { describe, expect, it } from 'vitest';
import { calculateTotals, invoiceBalance, toMinor, lineGross } from './money.js';
import { canTransition, JOB_CARD_TRANSITIONS } from './status.js';
import { validateCustomFields } from './schemas.js';

describe('calculateTotals', () => {
  it('sums labour, parts and transport with 8% tax', () => {
    const t = calculateTotals({
      taxRateBps: 800,
      lines: [
        { kind: 'LABOUR', quantity: 2, unitPrice: 25000 },
        { kind: 'PART', quantity: 1, unitPrice: 15050 },
        { kind: 'TRANSPORT', quantity: 1, unitPrice: 5000, taxable: false },
      ],
    });
    expect(t.labourTotal).toBe(50000);
    expect(t.partsTotal).toBe(15050);
    expect(t.otherTotal).toBe(5000);
    expect(t.taxableAmount).toBe(65050);
    expect(t.taxTotal).toBe(5204); // 650.50 * 8% = 52.04
    expect(t.total).toBe(75254);
  });

  it('applies line and document discounts before tax', () => {
    const t = calculateTotals({
      taxRateBps: 800,
      discount: 10000,
      lines: [{ kind: 'LABOUR', quantity: 1, unitPrice: 100000, discount: 0 }],
    });
    expect(t.taxableAmount).toBe(90000);
    expect(t.taxTotal).toBe(7200);
    expect(t.total).toBe(97200);
    expect(t.discountTotal).toBe(10000);
  });

  it('handles tax-inclusive prices', () => {
    const t = calculateTotals({ taxRateBps: 800, pricesIncludeTax: true, lines: [{ kind: 'PART', quantity: 1, unitPrice: 10800 }] });
    expect(t.total).toBe(10800);
    expect(t.taxTotal).toBe(800);
  });

  it('never lets discounts exceed line value', () => {
    const t = calculateTotals({ taxRateBps: 0, discount: 999999, lines: [{ kind: 'PART', quantity: 1, unitPrice: 500, discount: 900 }] });
    expect(t.total).toBe(0);
  });

  it('handles fractional quantities without float drift', () => {
    expect(lineGross(1.1, 3)).toBe(3); // 3.3 rounds to 3
    expect(lineGross(0.333, 30000)).toBe(9990);
    expect(lineGross(2.5, 1999)).toBe(4998); // 4997.5 -> 4998
  });

  it('rejects invalid input', () => {
    expect(() => calculateTotals({ taxRateBps: 800, lines: [{ kind: 'PART', quantity: 0, unitPrice: 1 }] })).toThrow();
    expect(() => calculateTotals({ taxRateBps: 800, lines: [{ kind: 'PART', quantity: 1, unitPrice: 1.5 }] })).toThrow();
  });
});

describe('invoiceBalance', () => {
  it('tracks partial and full payments', () => {
    expect(invoiceBalance({ total: 10000, payments: [], refunds: [] }).status).toBe('UNPAID');
    const p = invoiceBalance({ total: 10000, payments: [4000], refunds: [] });
    expect(p.status).toBe('PARTIALLY_PAID');
    expect(p.balance).toBe(6000);
    expect(invoiceBalance({ total: 10000, payments: [4000, 6000], refunds: [] }).status).toBe('PAID');
    expect(invoiceBalance({ total: 10000, payments: [10000], refunds: [10000] }).status).toBe('REFUNDED');
    expect(invoiceBalance({ total: 10000, payments: [10000], refunds: [], cancelled: true }).status).toBe('CANCELLED');
  });
});

describe('toMinor', () => {
  it('parses user amounts', () => {
    expect(toMinor('1,250.75')).toBe(125075);
    expect(toMinor(0.1 + 0.2)).toBe(30);
  });
});

describe('job card transitions', () => {
  it('only allows defined transitions', () => {
    expect(canTransition(JOB_CARD_TRANSITIONS, 'TESTING', 'QUALITY_CHECK')).toBe(true);
    expect(canTransition(JOB_CARD_TRANSITIONS, 'EQUIPMENT_RECEIVED', 'DELIVERED')).toBe(false);
    expect(canTransition(JOB_CARD_TRANSITIONS, 'CLOSED', 'REPAIR_IN_PROGRESS')).toBe(false);
  });
});

describe('validateCustomFields', () => {
  it('validates and coerces values', () => {
    const r = validateCustomFields(
      [
        { key: 'btu', label: 'Capacity (BTU)', type: 'number', required: true },
        { key: 'acType', label: 'AC type', type: 'select', required: false, options: ['Split', 'Cassette'] },
      ],
      { btu: '12000', acType: 'Window' },
    );
    expect(r.values.btu).toBe(12000);
    expect(r.errors.acType).toBeDefined();
    expect(validateCustomFields([{ key: 'x', label: 'X', type: 'text', required: true }], {}).valid).toBe(false);
  });
});
