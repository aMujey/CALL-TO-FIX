'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { api, type Page } from '@/lib/api';
import { dateTime, date, equipmentName } from '@/lib/format';
import type { ServiceRequest } from '@/lib/types';
import { Card, EmptyState, ErrorState, PageHeader, Pagination, Spinner, StatusBadge, Tabs } from '@/components/ui';
import { buttonClass } from '@/components/ui/styles';

export default function MyRequestsPage() {
  const [tab, setTab] = useState<'active' | 'all'>('active');
  const [page, setPage] = useState(1);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['my-requests', tab, page],
    queryFn: () => api.get<Page<ServiceRequest>>('/service-requests', { page, pageSize: 10, active: tab === 'active' ? true : undefined }),
  });
  return (
    <>
      <PageHeader title="My Bookings" description="Your service requests and appointments." actions={<Link href="/portal/request" className={buttonClass('accent')}><Plus className="size-4" /> New request</Link>} />
      <Tabs value={tab} onChange={(v) => { setTab(v); setPage(1); }} tabs={[{ value: 'active', label: 'Active' }, { value: 'all', label: 'All requests' }]} />
      <Card className="mt-4">
        {isLoading ? <Spinner /> : error ? <ErrorState error={error} retry={refetch} /> : !data?.items.length ? (
          <EmptyState title={tab === 'active' ? 'No active requests' : 'No requests yet'} action={<Link href="/portal/request" className={buttonClass('accent', 'sm')}>Request a service</Link>} />
        ) : (
          <>
            <ul className="divide-y divide-slate-100">
              {data.items.map((r) => {
                const appt = r.appointments.find((a) => ['CONFIRMED', 'PROPOSED', 'CHECKED_IN'].includes(a.status));
                return (
                  <li key={r.id}>
                    <Link href={`/portal/requests/${r.id}`} className="flex flex-col gap-2 px-5 py-4 hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <div className="font-semibold">{r.service.name} <span className="font-normal text-slate-500">· {equipmentName(r.equipment)}</span></div>
                        <div className="text-sm text-slate-500">
                          {r.number} · {date(r.createdAt)}
                          {appt && <> · <span className={appt.status === 'PROPOSED' ? 'font-semibold text-violet-700' : 'text-emerald-700'}>{appt.status === 'PROPOSED' ? 'Proposed: ' : ''}{dateTime(appt.startsAt)}</span></>}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {r.jobCard && <StatusBadge status={r.jobCard.status} />}
                        <StatusBadge status={r.status} />
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
            <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
          </>
        )}
      </Card>
    </>
  );
}
