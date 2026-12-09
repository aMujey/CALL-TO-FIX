'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, type Page } from '@/lib/api';
import type { JobListItem } from '@/lib/workshop-types';
import { JobCards } from '@/components/jobs/job-list';
import { EmptyState, ErrorState, PageHeader, Spinner, Tabs } from '@/components/ui';

export default function MyJobsPage() {
  const [tab, setTab] = useState<'open' | 'all'>('open');
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['my-jobs', tab], queryFn: () => api.get<Page<JobListItem>>('/portal/jobs', { ...(tab === 'open' ? { open: true } : {}), pageSize: 50 }) });
  return (
    <>
      <PageHeader title="My repairs" description="Track equipment that is with us" />
      <div className="mb-4"><Tabs value={tab} onChange={setTab} tabs={[{ value: 'open', label: 'In progress' }, { value: 'all', label: 'All' }]} /></div>
      {isLoading ? <Spinner /> : error || !data ? <ErrorState error={error} retry={refetch} /> : !data.items.length ? <EmptyState title="No repairs in progress" description="When we receive your equipment, its job card appears here." /> : <JobCards rows={data.items} base="/portal/jobs" />}
    </>
  );
}
