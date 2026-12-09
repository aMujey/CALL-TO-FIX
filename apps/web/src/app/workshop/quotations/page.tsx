'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, type Page } from '@/lib/api';
import { date, money } from '@/lib/format';
import { Card, DataTable, EmptyState, ErrorState, Input, PageHeader, Pagination, Spinner, StatusBadge, Tabs } from '@/components/ui';

interface Row { id: string; number: string; version: number; status: string; total: number; currency: string; createdAt: string; sentAt: string | null; customer: { name: string }; equipment: { name: string | null; brand: string; model: string }; jobCard: { id: string; number: string } }
const TABS = [
  { value: 'SENT,CLARIFICATION_REQUESTED', label: 'Awaiting customer' },
  { value: 'DRAFT', label: 'Drafts' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED,EXPIRED', label: 'Rejected / expired' },
  { value: '', label: 'All' },
];

export default function QuotationsPage() {
  const [tab, setTab] = useState(TABS[0]!.value);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['quotations', tab, q, page], queryFn: () => api.get<Page<Row>>('/quotations', { status: tab || undefined, q, page, pageSize: 25 }) });
  return (
    <>
      <PageHeader title="Quotations" description="Create quotations from a job card after inspection" />
      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <Tabs value={tab} onChange={(v) => { setTab(v); setPage(1); }} tabs={TABS} />
          <Input className="lg:w-64" placeholder="Number or customer" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Search quotations" />
        </div>
        {isLoading ? <Spinner /> : error || !data ? <ErrorState error={error} retry={refetch} /> : !data.items.length ? <EmptyState title="No quotations" /> : (
          <>
            <DataTable rows={data.items} rowHref={(r) => `/workshop/quotations/${r.id}`} columns={[
              { key: 'n', header: 'Quotation', cell: (r) => <Link href={`/workshop/quotations/${r.id}`} className="font-semibold text-brand-700">{r.number} v{r.version}</Link> },
              { key: 'c', header: 'Customer', cell: (r) => r.customer.name },
              { key: 'j', header: 'Job', hideSm: true, cell: (r) => r.jobCard.number },
              { key: 'd', header: 'Created', hideSm: true, cell: (r) => date(r.createdAt) },
              { key: 't', header: 'Total', cell: (r) => <span className="tabular-nums">{money(r.total, r.currency)}</span> },
              { key: 's', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
            ]} />
            <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
          </>
        )}
      </Card>
    </>
  );
}
