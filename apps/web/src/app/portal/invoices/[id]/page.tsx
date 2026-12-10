'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { api } from '@/lib/api';
import type { Invoice } from '@/lib/billing-types';
import { dateTime, money, statusLabel } from '@/lib/format';
import { InvoiceDocument } from '@/components/billing/invoice-view';
import { Alert, Button, Card, CardHeader, ErrorState, PageHeader, Spinner } from '@/components/ui';

export default function MyInvoicePage() {
  const { id } = useParams<{ id: string }>();
  const { data: inv, isLoading, error, refetch } = useQuery({ queryKey: ['my-invoice', id], queryFn: () => api.get<Invoice>(`/portal/invoices/${id}`) });
  if (isLoading) return <Spinner />;
  if (error || !inv) return <ErrorState error={error} retry={refetch} />;
  return (
    <>
      <PageHeader title={`Invoice ${inv.number}`} back={{ href: '/portal/invoices', label: 'Invoices' }} actions={<Button variant="secondary" onClick={() => window.print()}><Printer className="size-4" /> Print / save PDF</Button>} />
      {inv.balance > 0 && <Alert tone="info" className="mb-4 print:hidden">Balance due {money(inv.balance, inv.currency)}. You can pay at the workshop or by bank transfer; please quote {inv.number}.</Alert>}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2"><InvoiceDocument inv={inv} /></div>
        <Card className="h-fit print:hidden">
          <CardHeader title="Receipts" />
          {!inv.payments.length ? <p className="px-5 pb-5 text-sm text-slate-500">No payments yet.</p> : (
            <ul className="divide-y divide-slate-100">
              {inv.payments.map((p) => (
                <li key={p.id}><Link href={`/portal/payments/${p.id}`} className="flex items-center justify-between px-5 py-3 text-sm hover:bg-slate-50">
                  <span><span className="font-medium text-brand-700">{p.receiptNumber}</span><div className="text-xs text-slate-500">{dateTime(p.receivedAt)} · {statusLabel(p.method)}</div></span>
                  <span className="tabular-nums">{money(p.amount, inv.currency)}</span>
                </Link></li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
