'use client';

import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarCheck, CheckCircle2 } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { dateTime, equipmentName, METHOD_LABELS, statusLabel } from '@/lib/format';
import type { ServiceRequest } from '@/lib/types';
import { Alert, Button, Card, CardHeader, DescriptionList, ErrorState, Modal, PageHeader, Spinner, StatusBadge, Textarea } from '@/components/ui';

function NewBanner({ sr }: { sr: ServiceRequest }) {
  const sp = useSearchParams();
  if (sp.get('new') !== '1') return null;
  const appt = sr.appointments.find((a) => a.status === 'CONFIRMED');
  return (
    <Alert tone="success" title={appt ? 'Your appointment is confirmed' : 'Request received'} className="mb-6">
      {appt ? `See you on ${dateTime(appt.startsAt)}. ` : 'Our team will review it and confirm an appointment. '}Your reference is <b>{sr.number}</b>.
    </Alert>
  );
}

export default function RequestDetailPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const { data: sr, isLoading, error, refetch } = useQuery({ queryKey: ['request', id], queryFn: () => api.get<ServiceRequest>(`/service-requests/${id}`) });
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');

  if (isLoading) return <Spinner />;
  if (error || !sr) return <ErrorState error={error} retry={refetch} />;

  const proposed = sr.appointments.find((a) => a.status === 'PROPOSED');
  const confirmed = sr.appointments.find((a) => a.status === 'CONFIRMED' || a.status === 'CHECKED_IN');
  const canCancel = !sr.jobCard && !['CANCELLED', 'REJECTED', 'CONVERTED'].includes(sr.status);

  const run = async (key: string, fn: () => Promise<ServiceRequest>) => {
    setBusy(key);
    setActionError(null);
    try {
      qc.setQueryData(['request', id], await fn());
      qc.invalidateQueries({ queryKey: ['my-requests'] });
      qc.invalidateQueries({ queryKey: ['portal-summary'] });
      return true;
    } catch (e) {
      setActionError(e instanceof ApiError ? e.message : 'Something went wrong');
      return false;
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <PageHeader title={sr.service.name} description={`${sr.number} · ${equipmentName(sr.equipment)}`} back={{ href: '/portal/requests', label: 'My Bookings' }} actions={<StatusBadge status={sr.status} className="text-sm" />} />
      <Suspense fallback={null}><NewBanner sr={sr} /></Suspense>
      {actionError && <Alert tone="error" className="mb-4">{actionError}</Alert>}

      {proposed && (
        <Card className="mb-6 border-violet-200 bg-violet-50/50 p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="font-semibold text-violet-900">The workshop has proposed an appointment</div>
              <div className="text-violet-800">{dateTime(proposed.startsAt)} · {METHOD_LABELS[proposed.serviceMethod]}</div>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" loading={busy === 'decline'} onClick={() => run('decline', () => api.post(`/appointments/${proposed.id}/respond`, { accept: false }))}>Decline</Button>
              <Button variant="primary" loading={busy === 'accept'} onClick={() => run('accept', () => api.post(`/appointments/${proposed.id}/respond`, { accept: true }))}>Accept</Button>
            </div>
          </div>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {confirmed && (
            <Card className="flex items-center gap-4 p-5">
              <div className="grid size-12 place-items-center rounded-lg bg-emerald-50 text-emerald-700"><CalendarCheck className="size-6" /></div>
              <div>
                <div className="font-semibold">Appointment {confirmed.number}</div>
                <div className="text-sm text-slate-600">{dateTime(confirmed.startsAt)} · {METHOD_LABELS[confirmed.serviceMethod]}{confirmed.technician ? ` · ${confirmed.technician.displayName}` : ''}</div>
              </div>
            </Card>
          )}
          <Card>
            <CardHeader title="Request details" />
            <div className="p-5">
              <DescriptionList
                items={[
                  { label: 'Equipment', value: <Link className="text-brand-700" href={`/portal/equipment/${sr.equipment.id}`}>{equipmentName(sr.equipment)}</Link> },
                  { label: 'Service', value: sr.service.name },
                  { label: 'Service method', value: METHOD_LABELS[sr.serviceMethod] },
                  { label: 'Location', value: sr.serviceLocation || (sr.serviceMethod === 'WORKSHOP' ? 'At the workshop' : '') },
                  { label: 'Preferred date', value: sr.preferredDate ? `${sr.preferredDate.slice(0, 10)}${sr.preferredTime ? ` ${sr.preferredTime}` : ''}` : '' },
                  { label: 'Submitted', value: dateTime(sr.createdAt) },
                ]}
              />
              <div className="mt-5">
                <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Problem description</div>
                <p className="mt-1 whitespace-pre-line text-sm">{sr.problemDescription}</p>
              </div>
              {sr.comments && <div className="mt-4"><div className="text-xs font-medium uppercase tracking-wide text-slate-500">Comments</div><p className="mt-1 text-sm">{sr.comments}</p></div>}
              {sr.rejectionReason && <Alert tone="warning" className="mt-4" title="Reason">{sr.rejectionReason}</Alert>}
              {sr.attachments.length > 0 && (
                <div className="mt-5 flex flex-wrap gap-2">
                  {sr.attachments.map((a) => (
                    <a key={a.id} href={`/api/v1/files/${a.id}`} target="_blank" rel="noreferrer" className="size-20 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                      {a.kind === 'PHOTO' ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={`/api/v1/files/${a.id}`} alt={a.fileName} className="size-full object-cover" />
                      ) : (
                        <span className="grid size-full place-items-center text-xs text-slate-500">Video</span>
                      )}
                    </a>
                  ))}
                </div>
              )}
            </div>
          </Card>
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Progress" />
            <ol className="space-y-4 p-5">
              {(sr.history ?? []).map((h, i) => (
                <li key={i} className="flex gap-3">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand-600" />
                  <div>
                    <div className="text-sm font-medium">{statusLabel(h.toStatus)}</div>
                    <div className="text-xs text-slate-500">{dateTime(h.createdAt)}</div>
                  </div>
                </li>
              ))}
              {sr.jobCard && (
                <li className="flex gap-3">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                  <div className="text-sm">Job card {sr.jobCard.number}: <StatusBadge status={sr.jobCard.status} /></div>
                </li>
              )}
            </ol>
          </Card>
          {canCancel && <Button variant="secondary" className="w-full text-red-600" onClick={() => setCancelOpen(true)}>Cancel this request</Button>}
        </div>
      </div>

      <Modal open={cancelOpen} onClose={() => setCancelOpen(false)} title="Cancel request" size="sm" footer={
        <>
          <Button variant="ghost" onClick={() => setCancelOpen(false)}>Keep it</Button>
          <Button variant="danger" loading={busy === 'cancel'} onClick={async () => { if (await run('cancel', () => api.post(`/service-requests/${sr.id}/cancel`, { reason }))) setCancelOpen(false); }}>Cancel request</Button>
        </>
      }>
        <p className="mb-3 text-sm text-slate-600">Any confirmed appointment for this request will be released.</p>
        <Textarea rows={3} placeholder="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Reason" />
      </Modal>
    </>
  );
}
