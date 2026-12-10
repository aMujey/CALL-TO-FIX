'use client';

import { date, dateTime, equipmentName, money, statusLabel } from '@/lib/format';
import type { Invoice, Receipt } from '@/lib/billing-types';
import { QuotationTotals } from '@/components/quotations/quotation-view';
import { Card, StatusBadge } from '@/components/ui';

const KIND: Record<string, string> = { LABOUR: 'Labour', PART: 'Part', CONSUMABLE: 'Consumable', TRANSPORT: 'Transport', OTHER: 'Other' };

/** Printable tax invoice, shared by the workshop and the customer portal. */
export function InvoiceDocument({ inv }: { inv: Invoice }) {
  const cur = inv.currency;
  const b = inv.business;
  return (
    <Card className="overflow-hidden print:border-0 print:shadow-none">
      <div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="text-sm">
          <div className="text-lg font-bold">{b.legalName || b.name}</div>
          {b.address && <div className="text-slate-600">{b.address}</div>}
          <div className="text-slate-600">{[b.phone, b.email].filter(Boolean).join(' · ')}</div>
          {b.taxRegistrationNo && <div className="text-slate-600">{inv.taxName} reg. no. {b.taxRegistrationNo}</div>}
        </div>
        <div className="text-sm sm:text-right">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{inv.taxRateBps > 0 ? 'Tax invoice' : 'Invoice'}</div>
          <div className="text-xl font-bold">{inv.number ?? 'Draft'}</div>
          <div className="mt-1 flex gap-1.5 sm:justify-end"><StatusBadge status={inv.status} /> {inv.status === 'ISSUED' && <StatusBadge status={inv.paymentStatus} />}</div>
          {inv.issuedAt && <div className="mt-1 text-slate-600">Issued {date(inv.issuedAt)}</div>}
          {inv.dueAt && inv.status === 'ISSUED' && <div className="text-slate-600">Due {date(inv.dueAt)}</div>}
        </div>
      </div>
      <div className="grid gap-4 border-b border-slate-100 p-5 text-sm sm:grid-cols-2">
        <div>
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Bill to</div>
          <div className="mt-1 font-medium">{inv.customer.companyName || inv.customer.name}</div>
          {inv.customer.companyName && <div>{inv.customer.name}</div>}
          <div className="text-slate-600">{[inv.customer.address, inv.customer.island].filter(Boolean).join(', ')}</div>
          <div className="text-slate-600">{inv.customer.mobile} · {inv.customer.code}</div>
        </div>
        <div className="sm:text-right">
          {inv.jobCard && <div><span className="text-slate-500">Job card</span> {inv.jobCard.number}</div>}
          {inv.quotation && <div><span className="text-slate-500">Quotation</span> {inv.quotation.number} v{inv.quotation.version}</div>}
          {inv.equipment && <div><span className="text-slate-500">Equipment</span> {equipmentName(inv.equipment)}{inv.equipment.serialNumber ? ` · S/N ${inv.equipment.serialNumber}` : ''}</div>}
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr><th className="px-5 py-2 text-left">Item</th><th className="px-3 py-2 text-right">Qty</th><th className="px-3 py-2 text-right">Unit price</th><th className="px-3 py-2 text-right">Discount</th><th className="px-5 py-2 text-right">Amount</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {!inv.items.length && <tr><td colSpan={5} className="px-5 py-6 text-center text-slate-500">No lines yet</td></tr>}
            {inv.items.map((i) => (
              <tr key={i.id}>
                <td className="px-5 py-2.5"><div>{i.description}</div><div className="text-xs text-slate-500">{KIND[i.kind]}{!i.taxable && ' · not taxed'}</div></td>
                <td className="px-3 py-2.5 text-right tabular-nums">{Number(i.quantity)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{money(i.unitPrice, cur)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{i.discount ? money(i.discount, cur) : '—'}</td>
                <td className="px-5 py-2.5 text-right font-medium tabular-nums">{money(i.lineTotal, cur)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <QuotationTotals q={inv} />
      <div className="flex justify-end border-t border-slate-100 px-5 pb-5 pt-3">
        <dl className="w-full max-w-xs space-y-1 text-sm">
          <div className="flex justify-between"><dt className="text-slate-600">Paid</dt><dd className="tabular-nums">{money(inv.amountPaid, cur)}</dd></div>
          {!!inv.amountRefunded && <div className="flex justify-between"><dt className="text-slate-600">Refunded</dt><dd className="tabular-nums">−{money(inv.amountRefunded, cur)}</dd></div>}
          <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold"><dt>Balance due</dt><dd className="tabular-nums">{money(inv.balance, cur)}</dd></div>
        </dl>
      </div>
      {inv.notes && <div className="border-t border-slate-100 px-5 py-4 text-sm text-slate-600"><b>Notes:</b> {inv.notes}</div>}
      {inv.status === 'VOID' && <div className="border-t border-slate-100 bg-red-50 px-5 py-4 text-sm text-red-800"><b>Void</b> {dateTime(inv.voidedAt)}{inv.voidReason ? `: ${inv.voidReason}` : ''}</div>}
    </Card>
  );
}

/** Printable payment receipt. */
export function ReceiptDocument({ r }: { r: Receipt }) {
  return (
    <Card className="mx-auto max-w-lg p-6 text-sm print:border-0 print:shadow-none">
      <div className="text-center">
        <div className="text-lg font-bold">{r.business.name}</div>
        {r.business.address && <div className="text-slate-600">{r.business.address}</div>}
        {r.business.phone && <div className="text-slate-600">{r.business.phone}</div>}
        <div className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-500">Payment receipt</div>
        <div className="text-xl font-bold">{r.receiptNumber}</div>
        {r.status === 'REVERSED' && <div className="mt-1"><StatusBadge status="REVERSED" /></div>}
      </div>
      <dl className="mt-6 space-y-2">
        {[
          ['Received from', `${r.invoice.customer.name} (${r.invoice.customer.code})`],
          ['Date', dateTime(r.receivedAt)],
          ['For invoice', r.invoice.number ?? 'Advance payment'],
          ['Method', r.methodName + (r.reference ? ` · ${r.reference}` : '')],
          ...(r.receivedBy ? [['Received by', r.receivedBy]] : []),
        ].map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="text-slate-500">{k}</dt><dd className="text-right">{v}</dd></div>)}
        <div className="flex justify-between border-t border-slate-200 pt-3 text-lg font-bold"><dt>Amount</dt><dd className="tabular-nums">{money(r.amount, r.currency)}</dd></div>
        <div className="flex justify-between text-slate-600"><dt>Invoice balance now</dt><dd className="tabular-nums">{money(r.invoice.balance, r.invoice.currency)}</dd></div>
      </dl>
      {r.status === 'REVERSED' && <p className="mt-4 rounded bg-red-50 p-3 text-red-800">This payment was reversed{r.reversalReason ? `: ${r.reversalReason}` : ''}. {statusLabel('REVERSED')} receipts are not valid.</p>}
      <p className="mt-6 text-center text-xs text-slate-400">Thank you for your business.</p>
    </Card>
  );
}
