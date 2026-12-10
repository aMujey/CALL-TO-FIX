'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type Page } from '@/lib/api';
import { date, dateTime, statusLabel } from '@/lib/format';
import { useAction } from '@/lib/use-action';
import { ReasonModal } from '@/components/billing/payment-modals';
import { Alert, Button, Card, DataTable, EmptyState, ErrorState, Field, Input, Modal, PageHeader, Pagination, Select, Spinner, StatusBadge, Tabs, Textarea } from '@/components/ui';

interface Warranty { id: string; type: string; startsOn: string; endsOn: string; coveredComponents: string; conditions: string; status: string; equipmentName: string; jobCard: { id: string; number: string }; customer: { id: string; name: string; mobile: string }; _count: { claims: number } }
interface Claim {
  id: string; status: string; decisionNotes: string; createdAt: string; reviewedAt: string | null;
  warranty: { id: string; type: string; endsOn: string; coveredComponents: string; jobCard: { id: string; number: string } };
  serviceRequest: { id: string; number: string; problemDescription: string; createdAt: string; customer: { name: string }; jobCard: { id: string; number: string } | null; equipment: { name: string | null; brand: string; model: string; serialNumber: string | null; category: { name: string } } };
}
type TabKey = 'claims' | 'active' | 'expiring' | 'EXPIRED' | 'VOID';

function Review({ claim, onClose }: { claim: Claim; onClose: () => void }) {
  const qc = useQueryClient();
  const [v, setV] = useState({ status: 'APPROVED', notes: '' });
  const act = useAction();
  const save = async () => {
    const r = await act.run('rev', () => api.post(`/warranty-claims/${claim.id}/review`, v));
    if (r) { qc.invalidateQueries({ queryKey: ['warranty-claims'] }); onClose(); }
  };
  return (
    <Modal open onClose={onClose} title={`Warranty claim · ${claim.serviceRequest.number}`} footer={<><Button variant="ghost" onClick={onClose}>Back</Button><Button loading={act.busy === 'rev'} onClick={save}>Save decision</Button></>}>
      <div className="space-y-4 text-sm">
        {act.error && <Alert tone="error">{act.error}</Alert>}
        <div className="rounded-lg bg-slate-50 p-3">
          <div className="font-medium">{claim.serviceRequest.customer.name}: {claim.serviceRequest.problemDescription}</div>
          <div className="mt-1 text-slate-600">{statusLabel(claim.warranty.type)} warranty from job {claim.warranty.jobCard.number}, ends {date(claim.warranty.endsOn)}</div>
          <div className="text-slate-600">Covers: {claim.warranty.coveredComponents}</div>
        </div>
        <p className="text-slate-600">Decide after the inspection. Approving marks the job as a warranty job so repair can go ahead without a paid quotation.</p>
        <Field label="Decision">{(id) => <Select id={id} value={v.status} onChange={(e) => setV({ ...v, status: e.target.value })}><option value="UNDER_REVIEW">Still under review</option><option value="APPROVED">Approve: covered by warranty</option><option value="REJECTED">Reject: not covered</option></Select>}</Field>
        <Field label="Notes" required={v.status !== 'UNDER_REVIEW'} error={act.fieldErrors.notes}>{(id) => <Textarea id={id} rows={3} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} placeholder="Reason for the decision (shown on the job timeline)" />}</Field>
      </div>
    </Modal>
  );
}

export default function WarrantiesPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<TabKey>('claims');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [claimStatus, setClaimStatus] = useState('FLAGGED,UNDER_REVIEW');
  const [reviewing, setReviewing] = useState<Claim | null>(null);
  const [voiding, setVoiding] = useState<string | null>(null);
  const claims = useQuery({ queryKey: ['warranty-claims', claimStatus], queryFn: () => api.get<Claim[]>('/warranty-claims', { status: claimStatus || undefined }), enabled: tab === 'claims' });
  const list = useQuery({
    queryKey: ['warranties', tab, q, page],
    queryFn: () => api.get<Page<Warranty>>('/warranties', { status: tab === 'active' ? 'ACTIVE' : tab === 'expiring' ? undefined : tab, expiringWithinDays: tab === 'expiring' ? 30 : undefined, q: q || undefined, page }),
    enabled: tab !== 'claims',
  });
  return (
    <>
      <PageHeader title="Warranties" description="Warranties are created automatically when a job is delivered. New requests for covered equipment are flagged here." />
      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <Tabs value={tab} onChange={(v) => { setTab(v); setPage(1); }} tabs={[{ value: 'claims', label: 'Claims' }, { value: 'active', label: 'Active' }, { value: 'expiring', label: 'Ending in 30 days' }, { value: 'EXPIRED', label: 'Expired' }, { value: 'VOID', label: 'Void' }]} />
          {tab === 'claims'
            ? <Select aria-label="Claim status" className="lg:w-56" value={claimStatus} onChange={(e) => setClaimStatus(e.target.value)}><option value="FLAGGED,UNDER_REVIEW">To review</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option><option value="">All</option></Select>
            : <Input className="lg:w-64" placeholder="Job, customer, serial number" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Search warranties" />}
        </div>
        {tab === 'claims' ? (
          claims.isLoading ? <Spinner /> : claims.error || !claims.data ? <ErrorState error={claims.error} retry={claims.refetch} /> : !claims.data.length ? <EmptyState title="No warranty claims" /> : (
            <DataTable rows={claims.data} onRowClick={(c) => ['FLAGGED', 'UNDER_REVIEW'].includes(c.status) && setReviewing(c)} columns={[
              { key: 'r', header: 'Request', cell: (c) => <Link href={`/workshop/requests/${c.serviceRequest.id}`} className="font-semibold text-brand-700" onClick={(e) => e.stopPropagation()}>{c.serviceRequest.number}</Link> },
              { key: 'c', header: 'Customer', cell: (c) => <div><div>{c.serviceRequest.customer.name}</div><div className="max-w-xs truncate text-xs text-slate-500">{c.serviceRequest.problemDescription}</div></div> },
              { key: 'w', header: 'Warranty', hideSm: true, cell: (c) => <div>{statusLabel(c.warranty.type)} · job {c.warranty.jobCard.number}<div className="text-xs text-slate-500">ends {date(c.warranty.endsOn)}</div></div> },
              { key: 'd', header: 'Flagged', hideSm: true, cell: (c) => dateTime(c.createdAt) },
              { key: 's', header: 'Status', cell: (c) => <div><StatusBadge status={c.status} />{c.decisionNotes && <div className="mt-0.5 max-w-xs truncate text-xs text-slate-500">{c.decisionNotes}</div>}</div> },
              { key: 'a', header: '', cell: (c) => ['FLAGGED', 'UNDER_REVIEW'].includes(c.status) ? <Button size="sm" variant="secondary" onClick={(e) => { e.stopPropagation(); setReviewing(c); }}>Review</Button> : null },
            ]} />
          )
        ) : list.isLoading ? <Spinner /> : list.error || !list.data ? <ErrorState error={list.error} retry={list.refetch} /> : !list.data.items.length ? <EmptyState title="No warranties here" /> : (
          <>
            <DataTable rows={list.data.items} columns={[
              { key: 'j', header: 'Job', cell: (w) => <Link href={`/workshop/jobs/${w.jobCard.id}`} className="font-semibold text-brand-700">{w.jobCard.number}</Link> },
              { key: 'c', header: 'Customer / equipment', cell: (w) => <div><div>{w.customer.name}</div><div className="text-xs text-slate-500">{w.equipmentName}</div></div> },
              { key: 't', header: 'Type', cell: (w) => <div>{statusLabel(w.type)}<div className="max-w-xs truncate text-xs text-slate-500">{w.coveredComponents}</div></div> },
              { key: 'p', header: 'Period', hideSm: true, cell: (w) => `${date(w.startsOn)} – ${date(w.endsOn)}` },
              { key: 's', header: 'Status', cell: (w) => <StatusBadge status={w.status} /> },
              { key: 'a', header: '', cell: (w) => w.status === 'ACTIVE' ? <Button size="sm" variant="ghost" onClick={() => setVoiding(w.id)}>Void</Button> : null },
            ]} />
            <Pagination page={list.data.page} pages={list.data.pages} total={list.data.total} onPage={setPage} />
          </>
        )}
      </Card>
      {reviewing && <Review claim={reviewing} onClose={() => setReviewing(null)} />}
      <ReasonModal open={!!voiding} onClose={() => setVoiding(null)} title="Void warranty" confirm="Void warranty" danger onSubmit={(reason) => api.post(`/warranties/${voiding}/void`, { reason }).then(() => qc.invalidateQueries({ queryKey: ['warranties'] }))} />
    </>
  );
}
