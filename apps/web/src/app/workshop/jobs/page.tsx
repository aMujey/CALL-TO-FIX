'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { api, type Page } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { statusLabel } from '@/lib/format';
import type { JobListItem } from '@/lib/workshop-types';
import { JobTable } from '@/components/jobs/job-list';
import { useTechnicians } from '@/components/workshop/schedule-modal';
import { ButtonLink, Card, EmptyState, ErrorState, Input, PageHeader, Pagination, Select, Spinner, Tabs } from '@/components/ui';

const TABS = [
  { value: 'open', label: 'Open' },
  { value: 'AWAITING_QUOTATION,AWAITING_CUSTOMER_APPROVAL', label: 'Quotation stage' },
  { value: 'REPAIR_IN_PROGRESS,AWAITING_SPARE_PARTS,TESTING,QUALITY_CHECK', label: 'In repair' },
  { value: 'READY_FOR_COLLECTION', label: 'Ready' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'DELIVERED,CLOSED,CANCELLED', label: 'Finished' },
  { value: 'all', label: 'All' },
];

function Jobs() {
  const sp = useSearchParams();
  const { can } = useAuth();
  const s = sp.get('status');
  const [tab, setTab] = useState(s ? (TABS.some((t) => t.value === s) ? s : `single:${s}`) : 'open');
  const [q, setQ] = useState('');
  const [tech, setTech] = useState('');
  const [page, setPage] = useState(1);
  const { data: techs } = useTechnicians();
  const query = tab === 'open' ? { open: true } : tab === 'overdue' ? { overdue: true } : tab === 'all' ? {} : { status: tab.replace('single:', '') };
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['jobs', tab, q, tech, page], queryFn: () => api.get<Page<JobListItem>>('/jobs', { ...query, q, technicianId: tech || undefined, page, pageSize: 25 }) });
  const tabs = tab.startsWith('single:') ? [...TABS, { value: tab, label: statusLabel(tab.slice(7)) }] : TABS;
  return (
    <>
      <PageHeader title="Job cards" actions={can('jobs.manage') ? <ButtonLink href="/workshop/jobs/new">Walk-in job</ButtonLink> : undefined} />
      <Card>
        <div className="space-y-3 border-b border-slate-100 p-4">
          <Tabs value={tab} onChange={(v) => { setTab(v); setPage(1); }} tabs={tabs} />
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <Input className="pl-9" placeholder="Job number, customer, mobile, serial or equipment ID" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Search jobs" />
            </div>
            <Select className="sm:w-56" value={tech} onChange={(e) => { setTech(e.target.value); setPage(1); }} aria-label="Technician">
              <option value="">All technicians</option>
              {techs?.map((t) => <option key={t.id} value={t.id}>{t.displayName}</option>)}
            </Select>
          </div>
        </div>
        {isLoading ? <Spinner /> : error || !data ? <ErrorState error={error} retry={refetch} /> : !data.items.length ? <EmptyState title="No job cards" description="Jobs that match this view will appear here." /> : (
          <><JobTable rows={data.items} base="/workshop/jobs" /><Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} /></>
        )}
      </Card>
    </>
  );
}

export default function Page() {
  return <Suspense fallback={<Spinner />}><Jobs /></Suspense>;
}
