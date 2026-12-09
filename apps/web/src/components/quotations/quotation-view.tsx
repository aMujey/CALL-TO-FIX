'use client';

import { date, money, statusLabel } from '@/lib/format';
import type { Quotation } from '@/lib/workshop-types';
import { Card, StatusBadge } from '@/components/ui';

const KIND: Record<string, string> = { LABOUR: 'Labour', PART: 'Part', CONSUMABLE: 'Consumable', TRANSPORT: 'Transport', OTHER: 'Other' };

/** Read-only quotation document, shared by the workshop and the customer portal. */
export function QuotationDocument({ q }: { q: Quotation }) {
  const cur = q.currency;
  return (
    <Card className="overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Quotation</div>
          <div className="text-xl font-bold">{q.number} <span className="text-base font-medium text-slate-500">v{q.version}</span></div>
          <div className="mt-1 text-sm text-slate-600">Job card {q.jobCard.number} · {q.equipment.name || `${q.equipment.brand} ${q.equipment.model}`.trim() || q.equipment.category.name}</div>
        </div>
        <div className="text-sm sm:text-right">
          <StatusBadge status={q.status} className="text-sm" />
          {q.validUntil && <div className="mt-1 text-slate-600">Valid until {date(q.validUntil)}</div>}
          {q.estimatedCompletionDate && <div className="text-slate-600">Estimated completion {date(q.estimatedCompletionDate)}</div>}
        </div>
      </div>
      <div className="grid gap-4 p-5 sm:grid-cols-2">
        <div>
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Inspection findings</div>
          <p className="mt-1 whitespace-pre-line text-sm">{q.findings || '—'}</p>
        </div>
        <div>
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Recommended repairs</div>
          <p className="mt-1 whitespace-pre-line text-sm">{q.recommendedRepairs || '—'}</p>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr><th className="px-5 py-2 text-left">Item</th><th className="px-3 py-2 text-right">Qty</th><th className="px-3 py-2 text-right">Unit price</th><th className="px-3 py-2 text-right">Discount</th><th className="px-5 py-2 text-right">Amount</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {q.items.map((i, n) => (
              <tr key={i.id ?? n}>
                <td className="px-5 py-2.5"><div>{i.description}</div><div className="text-xs text-slate-500">{KIND[i.kind]}{!i.taxable && ' · not taxed'}</div></td>
                <td className="px-3 py-2.5 text-right tabular-nums">{Number(i.quantity)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{money(i.unitPrice, cur)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{i.discount ? money(i.discount, cur) : '—'}</td>
                <td className="px-5 py-2.5 text-right font-medium tabular-nums">{money(i.lineTotal ?? 0, cur)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <QuotationTotals q={q} />
      {q.notes && <div className="border-t border-slate-100 px-5 py-4 text-sm text-slate-600"><b>Notes:</b> {q.notes}</div>}
      {q.customerRemarks && <div className="border-t border-slate-100 bg-amber-50 px-5 py-4 text-sm"><b>Customer remarks ({statusLabel(q.status)}):</b> {q.customerRemarks}</div>}
    </Card>
  );
}

export function QuotationTotals({ q }: { q: Pick<Quotation, 'subtotal' | 'discountTotal' | 'taxTotal' | 'total' | 'taxName' | 'taxRateBps' | 'pricesIncludeTax' | 'currency'> }) {
  return (
    <div className="flex justify-end border-t border-slate-100 p-5">
      <dl className="w-full max-w-xs space-y-1 text-sm">
        <div className="flex justify-between"><dt className="text-slate-600">Subtotal</dt><dd className="tabular-nums">{money(q.subtotal, q.currency)}</dd></div>
        {!!q.discountTotal && <div className="flex justify-between"><dt className="text-slate-600">Discounts</dt><dd className="tabular-nums">−{money(q.discountTotal, q.currency)}</dd></div>}
        {q.taxRateBps > 0 && <div className="flex justify-between"><dt className="text-slate-600">{q.taxName} {(q.taxRateBps / 100).toFixed(q.taxRateBps % 100 ? 2 : 0)}%{q.pricesIncludeTax ? ' (included)' : ''}</dt><dd className="tabular-nums">{money(q.taxTotal, q.currency)}</dd></div>}
        <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold"><dt>Total</dt><dd className="tabular-nums">{money(q.total, q.currency)}</dd></div>
      </dl>
    </div>
  );
}
