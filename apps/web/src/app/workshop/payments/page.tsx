'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, type Page } from '@/lib/api';
import type { Payment } from '@/lib/billing-types';
import { dateTime, money, statusLabel, todayInTz } from '@/lib/format';
import { usePaymentMethods } from '@/components/billing/payment-modals';
import { Card, DataTable, EmptyState, ErrorState, Field, Input, PageHeader, Pagination, Select, Spinner, StatusBadge } from '@/components/ui';

type Row = Payment & { invoice: { id: string; number: string | null; customer: { id: string; name: string } } };

export default function PaymentsPage() {
  const today = todayInTz();
  const [f, setF] = useState({ from: `${today.slice(0, 8)}01`, to: today, method: '', q: '' });
  const [page, setPage] = useState(1);
  const { data: methods } = usePaymentMethods();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['payments', f, page],
    queryFn: () => api.get<Page<Row> & { validTotal: number }>('/payments', { from: f.from || undefined, to: f.to || undefined, method: f.method || undefined, q: f.q || undefined, page }),
  });
  const upd = (patch: Partial<typeof f>) => { setF({ ...f, ...patch }); setPage(1); };
  return (
    <>
      <PageHeader title="Payments" description="Every receipt issued. Reversed payments stay listed for the audit trail." />
      <Card>
        <div className="grid gap-3 border-b border-slate-100 p-4 sm:grid-cols-4">
          <Field label="From">{(id) => <Input id={id} type="date" value={f.from} onChange={(e) => upd({ from: e.target.value })} />}</Field>
          <Field label="To">{(id) => <Input id={id} type="date" value={f.to} onChange={(e) => upd({ to: e.target.value })} />}</Field>
          <Field label="Method">{(id) => <Select id={id} value={f.method} onChange={(e) => upd({ method: e.target.value })}><option value="">All</option>{(methods ?? []).map((m) => <option key={m.code} value={m.code}>{m.name}</option>)}</Select>}</Field>
          <Field label="Search">{(id) => <Input id={id} placeholder="Receipt, invoice, customer" value={f.q} onChange={(e) => upd({ q: e.target.value })} />}</Field>
        </div>
        {isLoading ? <Spinner /> : error || !data ? <ErrorState error={error} retry={refetch} /> : !data.items.length ? <EmptyState title="No payments in this period" /> : (
          <>
            <div className="border-b border-slate-100 px-5 py-3 text-sm text-slate-600">Collected (valid payments): <b className="tabular-nums">{money(data.validTotal)}</b></div>
            <DataTable rows={data.items} rowHref={(r) => `/workshop/payments/${r.id}`} columns={[
              { key: 'r', header: 'Receipt', cell: (r) => <Link href={`/workshop/payments/${r.id}`} className="font-semibold text-brand-700">{r.receiptNumber}</Link> },
              { key: 'd', header: 'Date', hideSm: true, cell: (r) => dateTime(r.receivedAt) },
              { key: 'c', header: 'Customer', cell: (r) => r.invoice.customer.name },
              { key: 'i', header: 'Invoice', hideSm: true, cell: (r) => r.invoice.number ?? 'Draft (advance)' },
              { key: 'm', header: 'Method', hideSm: true, cell: (r) => statusLabel(r.method) },
              { key: 'a', header: 'Amount', cell: (r) => <span className="tabular-nums">{money(r.amount, r.currency)}</span> },
              { key: 's', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
            ]} />
            <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
          </>
        )}
      </Card>
    </>
  );
}
