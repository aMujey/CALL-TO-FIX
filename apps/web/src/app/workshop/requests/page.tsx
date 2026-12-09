'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { api, type Page } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { dateTime, equipmentName, METHOD_LABELS, statusLabel } from '@/lib/format';
import type { ServiceRequest } from '@/lib/types';
import { PRIORITY_TONE } from '@/lib/workshop-types';
import { Badge, ButtonLink, Card, DataTable, EmptyState, ErrorState, Input, PageHeader, Pagination, Spinner, StatusBadge, Tabs } from '@/components/ui';

const TABS = [
  { value: 'action', label: 'Needs action', status: 'NEW,UNDER_REVIEW,ACCEPTED' },
  { value: 'proposed', label: 'Proposed', status: 'APPOINTMENT_PROPOSED' },
  { value: 'confirmed', label: 'Confirmed', status: 'APPOINTMENT_CONFIRMED' },
  { value: 'converted', label: 'Job created', status: 'CONVERTED' },
  { value: 'closed', label: 'Rejected / cancelled', status: 'REJECTED,CANCELLED' },
  { value: 'all', label: 'All', status: '' },
] as const;
type Tab = (typeof TABS)[number]['value'];

function RequestsList() {
  const sp = useSearchParams();
  const router = useRouter();
  const { can } = useAuth();
  const initial = sp.get('status') === 'NEW' ? 'action' : ((sp.get('tab') as Tab) ?? 'action');
  const [tab, setTab] = useState<Tab>(TABS.some((t) => t.value === initial) ? initial : 'action');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const status = TABS.find((t) => t.value === tab)!.status;
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['ws-requests', tab, q, page],
    queryFn: () => api.get<Page<ServiceRequest>>('/service-requests', { status, q, page, pageSize: 20 }),
  });

  return (
    <>
      <PageHeader title="Service requests" description="Online, phone and walk-in requests" actions={can('requests.manage') ? <ButtonLink href="/workshop/requests/new">New request</ButtonLink> : undefined} />
      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <Tabs value={tab} onChange={(v) => { setTab(v); setPage(1); router.replace(`/workshop/requests?tab=${v}`); }} tabs={TABS.map((t) => ({ value: t.value, label: t.label }))} />
          <div className="relative lg:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <Input className="pl-9" placeholder="Number, customer, mobile…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Search requests" />
          </div>
        </div>
        {isLoading ? <Spinner /> : error || !data ? <ErrorState error={error} retry={refetch} /> : data.items.length === 0 ? (
          <EmptyState title="No requests here" description="Requests that match this view will appear here." />
        ) : (
          <>
            <DataTable
              rows={data.items}
              rowHref={(r) => `/workshop/requests/${r.id}`}
              columns={[
                { key: 'n', header: 'Request', cell: (r) => <Link href={`/workshop/requests/${r.id}`} className="font-semibold text-brand-700">{r.number}</Link> },
                { key: 'c', header: 'Customer', cell: (r) => <div><div className="font-medium">{r.customer.name}</div><div className="text-xs text-slate-500">{r.customer.mobile}</div></div> },
                { key: 'e', header: 'Equipment / service', cell: (r) => <div><div>{equipmentName(r.equipment)}</div><div className="text-xs text-slate-500">{r.service.name}</div></div> },
                { key: 'm', header: 'Method', hideSm: true, cell: (r) => METHOD_LABELS[r.serviceMethod] },
                { key: 'p', header: 'Priority', hideSm: true, cell: (r) => <div className="flex gap-1">{r.priority !== 'NORMAL' && <Badge tone={PRIORITY_TONE[r.priority]}>{statusLabel(r.priority)}</Badge>}{r.warrantyFlag && <Badge tone="amber">Warranty?</Badge>}</div> },
                { key: 'd', header: 'Received', hideSm: true, cell: (r) => <span className="text-xs">{dateTime(r.createdAt)}</span> },
                { key: 's', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
              ]}
            />
            <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
          </>
        )}
      </Card>
    </>
  );
}

export default function Page() {
  return <Suspense fallback={<Spinner />}><RequestsList /></Suspense>;
}
