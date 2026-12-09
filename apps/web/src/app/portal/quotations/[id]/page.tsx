'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAction } from '@/lib/use-action';
import type { Quotation } from '@/lib/workshop-types';
import { QuotationDocument } from '@/components/quotations/quotation-view';
import { Alert, Button, Card, ErrorState, Field, Modal, PageHeader, Spinner, Textarea } from '@/components/ui';

export default function MyQuotationPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const { data: q, isLoading, error, refetch } = useQuery({ queryKey: ['my-quotation', id], queryFn: () => api.get<Quotation>(`/portal/quotations/${id}`) });
  const [mode, setMode] = useState<null | 'APPROVE' | 'REJECT' | 'CLARIFY'>(null);
  const [remarks, setRemarks] = useState('');
  const act = useAction();
  if (isLoading) return <Spinner />;
  if (error || !q) return <ErrorState error={error} retry={refetch} />;
  const submit = async () => {
    const r = await act.run('go', () => api.post<Quotation>(`/portal/quotations/${id}/respond`, { response: mode, remarks }));
    if (r) { qc.setQueryData(['my-quotation', id], r); qc.invalidateQueries({ queryKey: ['my-job', q.jobCard.id] }); setMode(null); }
  };
  const titles = { APPROVE: 'Approve quotation', REJECT: 'Decline quotation', CLARIFY: 'Ask a question' };
  return (
    <>
      <PageHeader title={`Quotation ${q.number}`} back={{ href: `/portal/jobs/${q.jobCard.id}`, label: `Job ${q.jobCard.number}` }} />
      {act.error && !mode && <Alert tone="error" className="mb-4">{act.error}</Alert>}
      {q.status === 'APPROVED' && <Alert tone="success" className="mb-4">Thank you. You approved this quotation and we are going ahead with the repair.</Alert>}
      {q.status === 'SUPERSEDED' && <Alert tone="info" className="mb-4">This quotation was replaced by a newer version.</Alert>}
      <QuotationDocument q={q} />
      {q.status === 'SENT' && (
        <Card className="sticky bottom-20 mt-5 flex flex-col gap-2 p-4 sm:flex-row sm:justify-end lg:bottom-4">
          <Button variant="ghost" onClick={() => { setRemarks(''); setMode('CLARIFY'); }}>Ask a question</Button>
          <Button variant="secondary" onClick={() => { setRemarks(''); setMode('REJECT'); }}>Decline</Button>
          <Button onClick={() => { setRemarks(''); setMode('APPROVE'); }}>Approve</Button>
        </Card>
      )}
      <Modal open={!!mode} onClose={() => setMode(null)} size="sm" title={mode ? titles[mode] : ''} footer={<><Button variant="ghost" onClick={() => setMode(null)}>Back</Button><Button variant={mode === 'REJECT' ? 'danger' : 'primary'} loading={act.busy === 'go'} onClick={submit}>{mode === 'APPROVE' ? 'Approve' : mode === 'REJECT' ? 'Decline' : 'Send question'}</Button></>}>
        <div className="space-y-3">
          {act.error && <Alert tone="error">{act.error}</Alert>}
          {mode === 'APPROVE' && <p className="text-sm text-slate-600">By approving, you agree to the work and the total shown. We will start the repair and keep you updated.</p>}
          {mode === 'REJECT' && <p className="text-sm text-slate-600">We will not carry out the repair. You can collect your equipment; an inspection fee may apply.</p>}
          <Field label={mode === 'CLARIFY' ? 'Your question' : 'Comments (optional)'} required={mode === 'CLARIFY'} error={act.fieldErrors.remarks}>{(fid) => <Textarea id={fid} rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} />}</Field>
        </div>
      </Modal>
    </>
  );
}
