'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarCheck, CheckCircle2, ShieldAlert } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { dateTime, equipmentName, METHOD_LABELS, statusLabel } from '@/lib/format';
import type { ServiceRequest } from '@/lib/types';
import { useAction } from '@/lib/use-action';
import { PRIORITY_TONE } from '@/lib/workshop-types';
import { ScheduleModal } from '@/components/workshop/schedule-modal';
import { ReceiveModal } from '@/components/workshop/receive-modal';
import { Alert, Badge, Button, Card, CardHeader, DescriptionList, ErrorState, Field, Modal, PageHeader, Select, Spinner, StatusBadge, Textarea } from '@/components/ui';

type SR = ServiceRequest & { assignedToId: string | null };
const OPEN = ['NEW', 'UNDER_REVIEW', 'ACCEPTED', 'APPOINTMENT_PROPOSED', 'APPOINTMENT_CONFIRMED'];

export default function WorkshopRequestPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const { can } = useAuth();
  const { data: sr, isLoading, error, refetch } = useQuery({ queryKey: ['ws-request', id], queryFn: () => api.get<SR>(`/service-requests/${id}`) });
  const { data: staff } = useQuery({ queryKey: ['staff-options'], queryFn: () => api.get<{ id: string; name: string }[]>('/staff/options'), enabled: can('requests.manage') });
  const act = useAction();
  const [modal, setModal] = useState<null | 'propose' | 'confirm' | 'reject' | 'cancel' | 'receive' | { reschedule: string }>(null);
  const [reason, setReason] = useState('');

  if (isLoading) return <Spinner />;
  if (error || !sr) return <ErrorState error={error} retry={refetch} />;

  const manage = can('requests.manage');
  const schedule = manage && can('appointments.manage');
  const isOpen = OPEN.includes(sr.status);
  const update = (next: SR) => {
    qc.setQueryData(['ws-request', id], next);
    qc.invalidateQueries({ queryKey: ['ws-requests'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
  };
  const post = (path: string, body: unknown = {}) => api.post<SR>(path, body).then((r) => { update(r); return r; });
  const active = sr.appointments.filter((a) => ['PROPOSED', 'CONFIRMED', 'CHECKED_IN'].includes(a.status));
  const current = active[0];

  return (
    <>
      <PageHeader
        title={`${sr.number} · ${sr.service.name}`}
        description={`${sr.customer.name} · ${equipmentName(sr.equipment)} · received ${dateTime(sr.createdAt)} via ${statusLabel(sr.source)}`}
        back={{ href: '/workshop/requests', label: 'Service requests' }}
        actions={<StatusBadge status={sr.status} className="text-sm" />}
      />
      {act.error && <Alert tone="error" className="mb-4">{act.error}</Alert>}
      {sr.warrantyFlag && (
        <Alert tone="warning" className="mb-4" title="Possible warranty claim">
          This equipment has an active warranty{sr.warrantyClaims[0] ? ` (${statusLabel(sr.warrantyClaims[0].warranty.type)}, ends ${sr.warrantyClaims[0].warranty.endsOn.slice(0, 10)})` : ''}. Check coverage after inspection.
        </Alert>
      )}

      {manage && isOpen && (
        <Card className="mb-6 p-4">
          <div className="flex flex-wrap gap-2">
            {sr.status === 'NEW' && <Button variant="secondary" loading={act.busy === 'review'} onClick={() => act.run('review', () => post(`/service-requests/${id}/review`))}>Mark under review</Button>}
            {['NEW', 'UNDER_REVIEW'].includes(sr.status) && <Button variant="secondary" loading={act.busy === 'accept'} onClick={() => act.run('accept', () => post(`/service-requests/${id}/accept`))}>Accept</Button>}
            {schedule && <Button variant="secondary" onClick={() => setModal('propose')}>Propose a time</Button>}
            {schedule && <Button variant="secondary" onClick={() => setModal('confirm')}>Confirm appointment</Button>}
            {can('jobs.manage') && ['ACCEPTED', 'APPOINTMENT_CONFIRMED', 'UNDER_REVIEW', 'NEW'].includes(sr.status) && <Button onClick={() => setModal('receive')}>Receive equipment / create job card</Button>}
            {['NEW', 'UNDER_REVIEW'].includes(sr.status) && <Button variant="ghost" className="text-red-600" onClick={() => { setReason(''); setModal('reject'); }}>Reject</Button>}
            <Button variant="ghost" className="text-red-600" onClick={() => { setReason(''); setModal('cancel'); }}>Cancel request</Button>
          </div>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {current && (
            <Card className="p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-4">
                  <div className="grid size-12 place-items-center rounded-lg bg-emerald-50 text-emerald-700"><CalendarCheck className="size-6" /></div>
                  <div>
                    <div className="font-semibold">{current.number} <StatusBadge status={current.status} /></div>
                    <div className="text-sm text-slate-600">{dateTime(current.startsAt)} · {METHOD_LABELS[current.serviceMethod]} · {current.technician?.displayName ?? 'No technician'}</div>
                  </div>
                </div>
                {schedule && current.status !== 'CHECKED_IN' && (
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setModal({ reschedule: current.id })}>Reschedule</Button>
                    {current.status === 'CONFIRMED' && <Button size="sm" variant="ghost" loading={act.busy === 'noshow'} onClick={() => act.run('noshow', async () => { await api.post(`/appointments/${current.id}/status`, { status: 'NO_SHOW' }); await refetch(); return true; })}>No show</Button>}
                  </div>
                )}
              </div>
            </Card>
          )}
          {sr.jobCard && (
            <Alert tone="success" title={`Job card ${sr.jobCard.number}`}>
              Status: {statusLabel(sr.jobCard.status)}. <Link className="font-semibold underline" href={`/workshop/jobs/${sr.jobCard.id}`}>Open job card</Link>
            </Alert>
          )}
          <Card>
            <CardHeader title="Request" />
            <div className="p-5">
              <DescriptionList items={[
                { label: 'Service', value: sr.service.name },
                { label: 'Booking type', value: sr.bookingMethod === 'AUTOMATIC' ? 'Instant booking' : 'Workshop confirmation' },
                { label: 'Service method', value: METHOD_LABELS[sr.serviceMethod] },
                { label: 'Location', value: sr.serviceLocation || (sr.serviceMethod === 'WORKSHOP' ? 'At the workshop' : '—') },
                { label: 'Preferred', value: sr.preferredDate ? `${sr.preferredDate.slice(0, 10)} ${sr.preferredTime ?? ''}` : '—' },
                { label: 'Priority', value: <Badge tone={PRIORITY_TONE[sr.priority]}>{statusLabel(sr.priority)}</Badge> },
              ]} />
              <div className="mt-5 text-xs font-medium uppercase tracking-wide text-slate-500">Problem description</div>
              <p className="mt-1 whitespace-pre-line text-sm">{sr.problemDescription}</p>
              {sr.comments && <><div className="mt-4 text-xs font-medium uppercase tracking-wide text-slate-500">Comments</div><p className="mt-1 text-sm">{sr.comments}</p></>}
              {sr.rejectionReason && <Alert tone="warning" className="mt-4" title="Reason">{sr.rejectionReason}</Alert>}
              {sr.attachments.length > 0 && (
                <div className="mt-5 flex flex-wrap gap-2">
                  {sr.attachments.map((a) => (
                    <a key={a.id} href={`/api/v1/files/${a.id}`} target="_blank" rel="noreferrer" className="size-20 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {a.kind === 'PHOTO' ? <img src={`/api/v1/files/${a.id}`} alt={a.fileName} className="size-full object-cover" /> : <span className="grid size-full place-items-center text-xs text-slate-500">Video</span>}
                    </a>
                  ))}
                </div>
              )}
            </div>
          </Card>
          {sr.appointments.length > 1 && (
            <Card>
              <CardHeader title="Appointment history" />
              <ul className="divide-y divide-slate-100">
                {sr.appointments.map((a) => (
                  <li key={a.id} className="flex items-center justify-between px-5 py-2.5 text-sm">
                    <span>{a.number} · {dateTime(a.startsAt)} · {a.technician?.displayName ?? '—'}</span>
                    <StatusBadge status={a.status} />
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Customer" />
            <div className="space-y-1 p-5 text-sm">
              <Link href={`/workshop/customers/${sr.customer.id}`} className="font-semibold text-brand-700">{sr.customer.name}</Link>
              <div>{sr.customer.code} · <a href={`tel:${sr.customer.mobile}`} className="text-brand-700">{sr.customer.mobile}</a></div>
              {sr.customer.email && <div>{sr.customer.email}</div>}
              <div className="text-slate-500">{sr.customer.island}</div>
              <div className="pt-2"><Link href={`/workshop/customers/${sr.customer.id}?equipment=${sr.equipment.id}`} className="text-brand-700">{equipmentName(sr.equipment)} ({sr.equipment.code})</Link></div>
            </div>
          </Card>
          {manage && (
            <Card>
              <CardHeader title="Handled by" />
              <div className="p-5">
                <Select aria-label="Assign to staff member" value={sr.assignedToId ?? ''} onChange={(e) => act.run('assign', () => post(`/service-requests/${id}/assign`, { userId: e.target.value || null }))}>
                  <option value="">Unassigned</option>
                  {staff?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </Select>
              </div>
            </Card>
          )}
          <Card>
            <CardHeader title="Status history" />
            <ol className="space-y-3 p-5">
              {(sr.history ?? []).map((h, i) => (
                <li key={i} className="flex gap-3">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand-600" />
                  <div>
                    <div className="text-sm font-medium">{statusLabel(h.toStatus)}</div>
                    {h.note && <div className="text-xs text-slate-600">{h.note}</div>}
                    <div className="text-xs text-slate-500">{dateTime(h.createdAt)}</div>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
          {sr.status === 'APPOINTMENT_PROPOSED' && (
            <Alert tone="info" title="Waiting for the customer"><ShieldAlert className="mr-1 inline size-4" />The customer can accept or decline the proposed time in their portal.</Alert>
          )}
        </div>
      </div>

      <ScheduleModal open={modal === 'propose'} onClose={() => setModal(null)} title="Propose an appointment" submitLabel="Send proposal" defaultTechnicianId={current?.technician?.id}
        defaultDate={sr.preferredDate?.slice(0, 10)} defaultTime={sr.preferredTime}
        onSubmit={(v) => post(`/service-requests/${id}/propose`, v)} />
      <ScheduleModal open={modal === 'confirm'} onClose={() => setModal(null)} title="Confirm an appointment" submitLabel="Confirm" defaultTechnicianId={current?.technician?.id}
        defaultDate={sr.preferredDate?.slice(0, 10)} defaultTime={sr.preferredTime}
        onSubmit={(v) => post(`/service-requests/${id}/confirm`, v)} />
      <ScheduleModal open={typeof modal === 'object' && modal !== null} onClose={() => setModal(null)} title="Reschedule appointment" submitLabel="Reschedule" defaultTechnicianId={current?.technician?.id}
        onSubmit={async (v) => { await api.post(`/appointments/${(modal as { reschedule: string }).reschedule}/reschedule`, v); await refetch(); return true; }} />
      <ReceiveModal open={modal === 'receive'} onClose={() => setModal(null)} meterType={null}
        onSubmit={async (v) => { const j = await api.post<{ id: string }>('/jobs', { serviceRequestId: id, ...v }); router.push(`/workshop/jobs/${j.id}`); return j; }} />

      <Modal open={modal === 'reject' || modal === 'cancel'} onClose={() => setModal(null)} size="sm" title={modal === 'reject' ? 'Reject request' : 'Cancel request'} footer={
        <>
          <Button variant="ghost" onClick={() => setModal(null)}>Back</Button>
          <Button variant="danger" loading={act.busy === 'close'} onClick={async () => {
            const r = await act.run('close', () => post(`/service-requests/${id}/${modal === 'reject' ? 'reject' : 'staff-cancel'}`, { reason }));
            if (r) setModal(null);
          }}>{modal === 'reject' ? 'Reject' : 'Cancel request'}</Button>
        </>
      }>
        <p className="mb-3 text-sm text-slate-600">The customer will see this reason. Any booked time is released.</p>
        <Field label="Reason" required error={act.fieldErrors.reason}>{(fid) => <Textarea id={fid} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
      </Modal>
    </>
  );
}
