'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Printer, Send } from 'lucide-react';
import { calculateTotals, fromMinor, toMinor } from '@ctf/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { Invoice } from '@/lib/billing-types';
import { dateTime, money, statusLabel } from '@/lib/format';
import { useAction } from '@/lib/use-action';
import { blankLine, LinesEditor, toApiLines, toEditLines, type EditLine } from '@/components/billing/lines-editor';
import { InvoiceDocument } from '@/components/billing/invoice-view';
import { PaymentModal, ReasonModal, RefundModal } from '@/components/billing/payment-modals';
import { QuotationTotals } from '@/components/quotations/quotation-view';
import { Alert, Button, Card, CardHeader, ErrorState, Field, Input, PageHeader, Spinner, StatusBadge, Textarea } from '@/components/ui';

function Editor({ inv, onSaved }: { inv: Invoice; onSaved: (i: Invoice) => void }) {
  const [lines, setLines] = useState<EditLine[]>(() => (inv.items.length ? toEditLines(inv.items) : [blankLine()]));
  const [h, setH] = useState({ discount: inv.discount ? String(fromMinor(inv.discount)) : '', notes: inv.notes, dueAt: inv.dueAt?.slice(0, 10) ?? '' });
  const act = useAction();
  const items = toApiLines(lines);
  const preview = (() => {
    try {
      const t = calculateTotals({ lines: items.filter((i) => i.quantity > 0), discount: toMinor(h.discount || 0), taxRateBps: inv.taxRateBps, pricesIncludeTax: inv.pricesIncludeTax });
      return { ...t, taxName: inv.taxName, taxRateBps: inv.taxRateBps, pricesIncludeTax: inv.pricesIncludeTax, currency: inv.currency };
    } catch { return null; }
  })();
  const body = () => ({ items, discount: toMinor(h.discount || 0), notes: h.notes, dueAt: h.dueAt || null });
  const save = () => act.run('save', () => api.put<Invoice>(`/invoices/${inv.id}`, body())).then((r) => r && onSaved(r));
  const issue = async () => {
    const saved = await act.run('issue', () => api.put<Invoice>(`/invoices/${inv.id}`, body()));
    if (!saved) return;
    const issued = await act.run('issue', () => api.post<Invoice>(`/invoices/${inv.id}/issue`));
    onSaved(issued ?? saved);
  };
  return (
    <div className="space-y-5">
      {act.error && <Alert tone="error">{act.error}</Alert>}
      <Card>
        <CardHeader title="Invoice lines" description={`Prices in ${inv.currency}${inv.pricesIncludeTax ? `, including ${inv.taxName}` : inv.taxRateBps ? `, before ${inv.taxName}` : ''}. Built from the approved quotation and parts used.`} />
        <LinesEditor lines={lines} onChange={setLines} currency={inv.currency} fieldErrors={act.fieldErrors} />
        <div className="grid gap-4 border-t border-slate-100 p-5 sm:grid-cols-2">
          <Field label={`Overall discount (${inv.currency})`} error={act.fieldErrors.discount}>{(id) => <Input id={id} type="number" min={0} step="0.01" value={h.discount} onChange={(e) => setH({ ...h, discount: e.target.value })} />}</Field>
          <Field label="Due date" hint="Leave empty to use the default payment terms">{(id) => <Input id={id} type="date" value={h.dueAt} onChange={(e) => setH({ ...h, dueAt: e.target.value })} />}</Field>
        </div>
        {preview && <QuotationTotals q={preview} />}
        <div className="border-t border-slate-100 p-5"><Field label="Notes on the invoice">{(id) => <Textarea id={id} rows={2} value={h.notes} onChange={(e) => setH({ ...h, notes: e.target.value })} />}</Field></div>
      </Card>
      <p className="text-xs text-slate-500">Totals here are a preview; the server recalculates every amount when you save. Once issued, an invoice cannot be edited, only voided.</p>
      <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" loading={act.busy === 'save'} onClick={save}>Save draft</Button>
        <Button loading={act.busy === 'issue'} disabled={!items.length} onClick={issue}><Send className="size-4" /> Save and issue</Button>
      </div>
    </div>
  );
}

export default function InvoicePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const { can } = useAuth();
  const { data: inv, isLoading, error, refetch } = useQuery({ queryKey: ['invoice', id], queryFn: () => api.get<Invoice>(`/invoices/${id}`) });
  const [modal, setModal] = useState<null | 'pay' | 'refund' | 'void' | { reverse: string }>(null);
  if (isLoading) return <Spinner />;
  if (error || !inv) return <ErrorState error={error} retry={refetch} />;
  const set = (n: Invoice) => {
    qc.setQueryData(['invoice', id], n);
    qc.invalidateQueries({ queryKey: ['invoices'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
    if (n.jobCard) qc.invalidateQueries({ queryKey: ['job', n.jobCard.id] });
  };
  const netPaid = inv.amountPaid - inv.amountRefunded;

  return (
    <>
      <PageHeader
        title={<span className="flex items-center gap-2">{inv.number ?? 'Draft invoice'} <StatusBadge status={inv.status === 'ISSUED' ? inv.paymentStatus : inv.status} className="text-sm" /></span>}
        description={`${inv.customer.name} · ${inv.customer.mobile}`}
        back={inv.jobCard ? { href: `/workshop/jobs/${inv.jobCard.id}`, label: `Job ${inv.jobCard.number}` } : { href: '/workshop/invoices', label: 'Invoices' }}
        actions={inv.status !== 'DRAFT' ? <Button variant="secondary" onClick={() => window.print()}><Printer className="size-4" /> Print</Button> : undefined}
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {inv.status === 'DRAFT' && can('invoices.write') ? <Editor inv={inv} onSaved={set} /> : <InvoiceDocument inv={inv} />}
        </div>
        <div className="space-y-5 print:hidden">
          <Card>
            <CardHeader title="Payments" />
            <div className="space-y-1 px-5 pb-3 text-sm">
              <div className="flex justify-between"><span className="text-slate-600">Total</span><span className="tabular-nums">{money(inv.total, inv.currency)}</span></div>
              <div className="flex justify-between"><span className="text-slate-600">Paid</span><span className="tabular-nums">{money(inv.amountPaid, inv.currency)}</span></div>
              {!!inv.amountRefunded && <div className="flex justify-between"><span className="text-slate-600">Refunded</span><span className="tabular-nums">{money(inv.amountRefunded, inv.currency)}</span></div>}
              <div className="flex justify-between font-semibold"><span>Balance</span><span className="tabular-nums">{money(inv.balance, inv.currency)}</span></div>
            </div>
            <ul className="divide-y divide-slate-100 border-t border-slate-100">
              {inv.payments.map((p) => (
                <li key={p.id} className="flex items-center gap-2 px-5 py-2.5 text-sm">
                  <Link href={`/workshop/payments/${p.id}`} className="flex-1">
                    <span className={p.status === 'REVERSED' ? 'line-through' : 'font-medium text-brand-700'}>{p.receiptNumber}</span>
                    <div className="text-xs text-slate-500">{dateTime(p.receivedAt)} · {statusLabel(p.method)}{p.isAdvance ? ' · advance' : ''}{p.status === 'REVERSED' ? ` · reversed: ${p.reversalReason}` : ''}</div>
                  </Link>
                  <span className="tabular-nums">{money(p.amount, inv.currency)}</span>
                  {p.status === 'VALID' && can('payments.correct') && <Button size="sm" variant="ghost" className="text-red-600" onClick={() => setModal({ reverse: p.id })}>Reverse</Button>}
                </li>
              ))}
              {inv.refunds.map((r) => (
                <li key={r.id} className="flex items-center gap-2 px-5 py-2.5 text-sm">
                  <div className="flex-1"><span className="font-medium">Refund</span><div className="text-xs text-slate-500">{dateTime(r.refundedAt)} · {statusLabel(r.method)} · {r.reason}</div></div>
                  <span className="tabular-nums text-red-700">−{money(r.amount, inv.currency)}</span>
                </li>
              ))}
              {!inv.payments.length && !inv.refunds.length && <li className="px-5 py-3 text-sm text-slate-500">No payments yet.</li>}
            </ul>
            <div className="space-y-2 border-t border-slate-100 p-4">
              {inv.status !== 'VOID' && inv.balance > 0 && can('payments.record') && <Button className="w-full" onClick={() => setModal('pay')}>{inv.status === 'DRAFT' ? 'Record advance payment' : 'Record payment'}</Button>}
              {netPaid > 0 && can('payments.correct') && <Button className="w-full" variant="secondary" onClick={() => setModal('refund')}>Record refund</Button>}
              {inv.status !== 'VOID' && can('invoices.void') && <Button className="w-full" variant="ghost" onClick={() => setModal('void')}>Void invoice</Button>}
            </div>
          </Card>
          {!!inv.history.length && (
            <Card>
              <CardHeader title="History" />
              <ol className="space-y-2 p-5">{inv.history.map((h, i) => <li key={i} className="text-sm"><span className="font-medium">{statusLabel(h.toStatus)}</span><div className="text-xs text-slate-500">{dateTime(h.createdAt)}{h.note ? ` · ${h.note}` : ''}</div></li>)}</ol>
            </Card>
          )}
          {inv.status === 'VOID' && <Alert tone="warning">This invoice is void. {inv.jobCard ? 'Create a new invoice from the job card if needed.' : ''}</Alert>}
        </div>
      </div>
      {modal === 'pay' && <PaymentModal inv={inv} open onClose={() => setModal(null)} onDone={(rid) => { setModal(null); refetch(); qc.invalidateQueries({ queryKey: ['invoices'] }); router.push(`/workshop/payments/${rid}?print=1`); }} />}
      {modal === 'refund' && <RefundModal inv={inv} open onClose={() => setModal(null)} onDone={(n) => { set(n); setModal(null); }} />}
      <ReasonModal open={modal === 'void'} onClose={() => setModal(null)} title="Void invoice" confirm="Void invoice" danger label="Why is this invoice being voided?"
        onSubmit={(reason) => api.post<Invoice>(`/invoices/${id}/void`, { reason }).then(set)} />
      <ReasonModal open={!!modal && typeof modal === 'object'} onClose={() => setModal(null)} title="Reverse payment" confirm="Reverse payment" danger label="Why is this payment being reversed?"
        onSubmit={(reason) => api.post<Invoice>(`/payments/${(modal as { reverse: string }).reverse}/reverse`, { reason }).then(set)} />
    </>
  );
}
