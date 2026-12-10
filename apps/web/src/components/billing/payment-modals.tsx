'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fromMinor, toMinor } from '@ctf/shared';
import { api } from '@/lib/api';
import type { Invoice, PaymentMethod } from '@/lib/billing-types';
import { money } from '@/lib/format';
import { useAction } from '@/lib/use-action';
import { Alert, Button, Field, Input, Modal, Select, Textarea } from '@/components/ui';

export function usePaymentMethods() {
  return useQuery({ queryKey: ['payment-methods'], queryFn: () => api.get<PaymentMethod[]>('/payment-methods'), staleTime: 300_000 });
}

export function PaymentModal({ inv, open, onClose, onDone }: { inv: Invoice; open: boolean; onClose: () => void; onDone: (receiptId: string) => void }) {
  const { data: methods } = usePaymentMethods();
  const [v, setV] = useState({ amount: String(fromMinor(inv.balance)), method: 'CASH', reference: '', notes: '' });
  const act = useAction();
  const save = async () => {
    const r = await act.run('pay', () => api.post<{ id: string }>(`/invoices/${inv.id}/payments`, { amount: toMinor(v.amount || 0), method: v.method, reference: v.reference, notes: v.notes }));
    if (r) onDone(r.id);
  };
  return (
    <Modal open={open} onClose={onClose} size="sm" title={inv.status === 'DRAFT' ? 'Record advance payment' : 'Record payment'} footer={<><Button variant="ghost" onClick={onClose}>Back</Button><Button loading={act.busy === 'pay'} onClick={save}>Save and print receipt</Button></>}>
      <div className="space-y-4">
        {act.error && <Alert tone="error">{act.error}</Alert>}
        <p className="text-sm text-slate-600">Balance due: <b>{money(inv.balance, inv.currency)}</b></p>
        <Field label={`Amount (${inv.currency})`} required error={act.fieldErrors.amount}>{(id) => <Input id={id} type="number" min={0} step="0.01" inputMode="decimal" value={v.amount} onChange={(e) => setV({ ...v, amount: e.target.value })} />}</Field>
        <Field label="Method" required error={act.fieldErrors.method}>{(id) => <Select id={id} value={v.method} onChange={(e) => setV({ ...v, method: e.target.value })}>{(methods ?? []).map((m) => <option key={m.code} value={m.code}>{m.name}</option>)}</Select>}</Field>
        <Field label="Reference" hint="Transfer reference, card slip number, etc.">{(id) => <Input id={id} value={v.reference} onChange={(e) => setV({ ...v, reference: e.target.value })} />}</Field>
        <Field label="Notes">{(id) => <Input id={id} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} />}</Field>
      </div>
    </Modal>
  );
}

export function RefundModal({ inv, open, onClose, onDone }: { inv: Invoice; open: boolean; onClose: () => void; onDone: (inv: Invoice) => void }) {
  const { data: methods } = usePaymentMethods();
  const valid = inv.payments.filter((p) => p.status === 'VALID');
  const [v, setV] = useState({ amount: '', method: 'CASH', reference: '', reason: '', paymentId: '' });
  const act = useAction();
  const save = async () => {
    const r = await act.run('refund', () => api.post<Invoice>(`/invoices/${inv.id}/refunds`, { amount: toMinor(v.amount || 0), method: v.method, reference: v.reference, reason: v.reason, paymentId: v.paymentId || null }));
    if (r) onDone(r);
  };
  return (
    <Modal open={open} onClose={onClose} size="sm" title="Record refund" footer={<><Button variant="ghost" onClick={onClose}>Back</Button><Button variant="danger" loading={act.busy === 'refund'} onClick={save}>Record refund</Button></>}>
      <div className="space-y-4">
        {act.error && <Alert tone="error">{act.error}</Alert>}
        <p className="text-sm text-slate-600">Paid and not yet refunded: <b>{money(inv.amountPaid - inv.amountRefunded, inv.currency)}</b></p>
        <Field label={`Amount (${inv.currency})`} required error={act.fieldErrors.amount}>{(id) => <Input id={id} type="number" min={0} step="0.01" value={v.amount} onChange={(e) => setV({ ...v, amount: e.target.value })} />}</Field>
        <Field label="Against receipt" error={act.fieldErrors.paymentId}>{(id) => <Select id={id} value={v.paymentId} onChange={(e) => setV({ ...v, paymentId: e.target.value })}><option value="">Not linked to one receipt</option>{valid.map((p) => <option key={p.id} value={p.id}>{p.receiptNumber} · {money(p.amount, inv.currency)}</option>)}</Select>}</Field>
        <Field label="Paid back by" required>{(id) => <Select id={id} value={v.method} onChange={(e) => setV({ ...v, method: e.target.value })}>{(methods ?? []).map((m) => <option key={m.code} value={m.code}>{m.name}</option>)}</Select>}</Field>
        <Field label="Reference">{(id) => <Input id={id} value={v.reference} onChange={(e) => setV({ ...v, reference: e.target.value })} />}</Field>
        <Field label="Reason" required error={act.fieldErrors.reason}>{(id) => <Textarea id={id} rows={2} value={v.reason} onChange={(e) => setV({ ...v, reason: e.target.value })} />}</Field>
      </div>
    </Modal>
  );
}

/** A modal that asks for a reason and posts it. */
export function ReasonModal({ open, onClose, title, label = 'Reason', confirm, danger, onSubmit }: { open: boolean; onClose: () => void; title: string; label?: string; confirm: string; danger?: boolean; onSubmit: (reason: string) => Promise<unknown> }) {
  const [reason, setReason] = useState('');
  const act = useAction();
  return (
    <Modal open={open} onClose={onClose} size="sm" title={title} footer={<><Button variant="ghost" onClick={onClose}>Back</Button><Button variant={danger ? 'danger' : 'primary'} loading={act.busy === 'go'} onClick={async () => { const ok = await act.run('go', async () => { await onSubmit(reason); return true; }); if (ok) { setReason(''); onClose(); } }}>{confirm}</Button></>}>
      <div className="space-y-4">
        {act.error && <Alert tone="error">{act.error}</Alert>}
        <Field label={label} required error={act.fieldErrors.reason}>{(id) => <Textarea id={id} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
      </div>
    </Modal>
  );
}
