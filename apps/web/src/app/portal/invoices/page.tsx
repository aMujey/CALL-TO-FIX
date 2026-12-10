'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { api, type Page } from '@/lib/api';
import type { InvoiceRow } from '@/lib/billing-types';
import { date, money } from '@/lib/format';
import { Card, EmptyState, ErrorState, PageHeader, Spinner, StatusBadge } from '@/components/ui';

export default function MyInvoicesPage() {
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['my-invoices'], queryFn: () => api.get<Page<InvoiceRow>>('/portal/invoices', { pageSize: 50 }) });
  return (
    <>
      <PageHeader title="Invoices & payments" description="Your invoices and receipts" />
      {isLoading ? <Spinner /> : error || !data ? <ErrorState error={error} retry={refetch} /> : !data.items.length ? <EmptyState title="No invoices yet" /> : (
        <Card>
          <ul className="divide-y divide-slate-100">
            {data.items.map((i) => (
              <li key={i.id}>
                <Link href={`/portal/invoices/${i.id}`} className="flex items-center gap-3 px-5 py-4 hover:bg-slate-50">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">{i.number}</div>
                    <div className="text-sm text-slate-500">{date(i.issuedAt)}{i.jobCard ? ` · job ${i.jobCard.number}` : ''}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-medium tabular-nums">{money(i.total, i.currency)}</div>
                    {i.balance > 0 && <div className="text-xs text-red-700">Balance {money(i.balance, i.currency)}</div>}
                  </div>
                  <StatusBadge status={i.paymentStatus} />
                  <ChevronRight className="size-4 text-slate-400" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
