'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, type Page } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { JobListItem } from '@/lib/workshop-types';
import { JobCards } from '@/components/jobs/job-list';
import { EmptyState, ErrorState, PageHeader, Spinner, Tabs } from '@/components/ui';

export default function TechnicianHome() {
  const { me } = useAuth();
  const [tab, setTab] = useState<'open' | 'ready' | 'done'>('open');
  const query = tab === 'open' ? { open: true, technicianId: me.technicianId } : tab === 'ready' ? { status: 'READY_FOR_COLLECTION', technicianId: me.technicianId } : { status: 'DELIVERED,CLOSED', technicianId: me.technicianId };
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['jobs', 'tech', tab], queryFn: () => api.get<Page<JobListItem>>('/jobs', { ...query, pageSize: 50 }), refetchInterval: 60_000 });
  const rows = tab === 'open' ? data?.items.filter((j) => j.status !== 'READY_FOR_COLLECTION') : data?.items;
  return (
    <>
      <PageHeader title={`Hello, ${me.name.split(' ')[0]}`} description="Jobs assigned to you" />
      <div className="mb-4"><Tabs value={tab} onChange={setTab} tabs={[{ value: 'open', label: 'To do' }, { value: 'ready', label: 'Ready' }, { value: 'done', label: 'Completed' }]} /></div>
      {isLoading ? <Spinner /> : error || !rows ? <ErrorState error={error} retry={refetch} /> : !rows.length ? <EmptyState title="Nothing here" description={tab === 'open' ? 'New jobs assigned to you will appear here.' : undefined} /> : <JobCards rows={rows} base="/technician/jobs" staff />}
    </>
  );
}
