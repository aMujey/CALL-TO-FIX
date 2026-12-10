'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, MessageSquarePlus, Phone, Receipt, ShieldCheck, UserPlus, X } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn, date, dateTime, equipmentName, METHOD_LABELS, money, statusLabel } from '@/lib/format';
import { useAction } from '@/lib/use-action';
import { PRIORITY_TONE, type JobDetail } from '@/lib/workshop-types';
import { PhotoUploader, type Uploaded } from '@/components/photo-uploader';
import { useTechnicians } from '@/components/workshop/schedule-modal';
import { InspectionPanel } from './inspection-panel';
import { PartsPanel } from './parts-panel';
import { JobSection, SECTION_DEFS } from './job-sections';
import { Alert, Badge, Button, Card, CardHeader, ErrorState, Field, Input, Modal, PageHeader, Select, Spinner, StatusBadge, Tabs, Textarea } from '@/components/ui';

type Tab = 'details' | 'inspection' | 'quotations' | 'parts' | 'activity' | 'photos';

/** Statuses that ask for a note or extra detail before moving. */
const NEEDS_NOTE: Record<string, { label: string; required?: boolean; handover?: boolean }> = {
  CANCELLED: { label: 'Reason for cancelling', required: true },
  READY_FOR_COLLECTION: { label: 'Quality check remarks' },
  AWAITING_SPARE_PARTS: { label: 'Which parts are awaited? (shown to the customer)' },
  DELIVERED: { label: 'Handover note', handover: true },
  REPAIR_IN_PROGRESS: { label: 'Note (optional)' },
};

const ACTION_LABEL: Record<string, string> = {
  AWAITING_INSPECTION: 'Ready for inspection', INSPECTION_IN_PROGRESS: 'Start inspection', AWAITING_QUOTATION: 'Needs quotation',
  AWAITING_CUSTOMER_APPROVAL: 'Awaiting approval', AWAITING_SPARE_PARTS: 'Waiting for parts', REPAIR_IN_PROGRESS: 'Start / resume repair',
  TESTING: 'Repair done, start testing', QUALITY_CHECK: 'Send to quality check', READY_FOR_COLLECTION: 'Approve quality / ready', DELIVERED: 'Hand over to customer',
  CLOSED: 'Close job', CANCELLED: 'Cancel job',
};

export function JobWorkspace({ id, variant }: { id: string; variant: 'workshop' | 'technician' }) {
  const qc = useQueryClient();
  const router = useRouter();
  const { can, me } = useAuth();
  const key = ['job', id];
  const { data: job, isLoading, error, refetch } = useQuery({ queryKey: key, queryFn: () => api.get<JobDetail>(`/jobs/${id}`) });
  const [tab, setTab] = useState<Tab>('details');
  const [moveTo, setMoveTo] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [handoverTo, setHandoverTo] = useState('');
  const [assignOpen, setAssignOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [photos, setPhotos] = useState<Uploaded[]>([]);
  const [photoContext, setPhotoContext] = useState('WORK');
  const act = useAction();
  const { data: techs } = useTechnicians();

  if (isLoading) return <Spinner />;
  if (error || !job) return <ErrorState error={error} retry={refetch} />;

  const manager = can('jobs.manage');
  const set = (j: JobDetail) => { qc.setQueryData(key, j); qc.invalidateQueries({ queryKey: ['jobs'] }); qc.invalidateQueries({ queryKey: ['dashboard'] }); };
  const reload = () => { refetch(); qc.invalidateQueries({ queryKey: ['jobs'] }); };
  const pendingMine = job.assignments.find((a) => a.technician.id === me.technicianId && !a.acceptedAt);
  const finished = ['DELIVERED', 'CLOSED', 'CANCELLED'].includes(job.status);
  const latestQuote = job.quotations[0];
  const base = variant === 'workshop' ? '/workshop' : '/technician';

  const doMove = async () => {
    if (!moveTo) return;
    const r = await act.run('move', () => api.post<JobDetail>(`/jobs/${id}/status`, { to: moveTo, note, handoverTo: handoverTo || undefined }));
    if (r) { set(r); setMoveTo(null); }
  };
  const startMove = (to: string) => {
    act.clear();
    setNote('');
    setHandoverTo(job.handoverTo || job.customer.name);
    if (NEEDS_NOTE[to] || to === 'CLOSED') setMoveTo(to);
    else act.run('move', () => api.post<JobDetail>(`/jobs/${id}/status`, { to })).then((r) => r && set(r));
  };

  const header = (
    <PageHeader
      title={<span className="flex flex-wrap items-center gap-2">{job.number} <StatusBadge status={job.status} className="text-sm" /></span>}
      description={`${job.customer.name} · ${equipmentName(job.equipment)} · ${job.service.name}`}
      back={{ href: `${base}${variant === 'workshop' ? '/jobs' : ''}`, label: variant === 'workshop' ? 'Job cards' : 'My jobs' }}
    />
  );

  return (
    <>
      {header}
      {act.error && !moveTo && <Alert tone="error" className="mb-4">{act.error}</Alert>}
      {job.status === 'AWAITING_CUSTOMER_APPROVAL' && latestQuote && (
        <Alert tone="info" className="mb-4" title={`Quotation ${latestQuote.number} v${latestQuote.version}: ${statusLabel(latestQuote.status)}`}>
          {latestQuote.status === 'APPROVED' ? 'The customer approved the quotation. Repair can start.' : 'Repair can start once the customer approves.'}
        </Alert>
      )}

      {!!job.allowedNext.length && !finished && (
        <Card className="sticky top-16 z-20 mb-6 p-3 lg:static">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-xs font-semibold uppercase text-slate-500">Next step</span>
            {job.allowedNext.filter((s) => s !== 'CANCELLED').map((s) => (
              <Button key={s} size="sm" variant={s === 'CANCELLED' ? 'ghost' : 'primary'} loading={act.busy === 'move' && !moveTo} onClick={() => startMove(s)}>{ACTION_LABEL[s] ?? statusLabel(s)}</Button>
            ))}
            {job.allowedNext.includes('CANCELLED') && <Button size="sm" variant="ghost" className="ml-auto text-red-600" onClick={() => startMove('CANCELLED')}>Cancel job</Button>}
          </div>
        </Card>
      )}
      {job.status === 'DELIVERED' && job.allowedNext.includes('CLOSED') && (
        <Card className="mb-6 flex items-center justify-between p-3"><span className="text-sm text-slate-600">Delivered to {job.handoverTo} on {dateTime(job.handoverAt)}.</span><Button size="sm" variant="secondary" onClick={() => startMove('CLOSED')}>Close job</Button></Card>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-5 lg:col-span-2">
          <Tabs value={tab} onChange={setTab} tabs={[
            { value: 'details', label: 'Job card' },
            { value: 'inspection', label: 'Inspection', count: job.inspections.length },
            ...(variant === 'workshop' || job.quotations.length ? [{ value: 'quotations' as Tab, label: 'Quotations', count: job.quotations.length }] : []),
            { value: 'parts', label: 'Parts', count: job.parts.filter((p) => !p.returnedAt).length },
            { value: 'activity', label: 'Timeline & notes' },
            { value: 'photos', label: 'Photos', count: job.attachments.length },
          ]} />
          {tab === 'details' && SECTION_DEFS.map((d) => (
            <JobSection key={d.key} job={job} def={d} onSaved={set} canEdit={!['CLOSED', 'CANCELLED'].includes(job.status) && (d.manager ? manager : !!job.canWork)} />
          ))}
          {tab === 'inspection' && <InspectionPanel job={job} onChanged={reload} />}
          {tab === 'parts' && <PartsPanel job={job} onChanged={reload} />}
          {tab === 'quotations' && (
            <Card>
              <CardHeader title="Quotations" actions={can('quotations.write') && ['INSPECTION_IN_PROGRESS', 'AWAITING_QUOTATION', 'REPAIR_IN_PROGRESS'].includes(job.status) && !job.quotations.some((q) => ['DRAFT', 'SENT', 'CLARIFICATION_REQUESTED'].includes(q.status)) ? (
                <Button size="sm" loading={act.busy === 'quote'} onClick={async () => { const q = await act.run('quote', () => api.post<{ id: string }>(`/jobs/${id}/quotations`, { items: [] })); if (q) router.push(`/workshop/quotations/${q.id}`); }}>New quotation</Button>
              ) : undefined} />
              {!job.quotations.length ? <p className="px-5 py-8 text-center text-sm text-slate-500">No quotations yet.</p> : (
                <ul className="divide-y divide-slate-100">
                  {job.quotations.map((q) => (
                    <li key={q.id}>
                      {can('quotations.read') ? (
                        <Link href={`/workshop/quotations/${q.id}`} className="flex items-center justify-between px-5 py-3 hover:bg-slate-50"><span className="text-sm font-medium">{q.number} v{q.version}</span><span className="flex items-center gap-3 text-sm">{money(q.total, q.currency)} <StatusBadge status={q.status} /></span></Link>
                      ) : (
                        <div className="flex items-center justify-between px-5 py-3"><span className="text-sm font-medium">{q.number} v{q.version}</span><StatusBadge status={q.status} /></div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
          {tab === 'activity' && (
            <Card>
              {(job.canWork || manager) && (
                <div className="space-y-2 border-b border-slate-100 p-4">
                  <Textarea rows={2} placeholder="Add a note or progress update" value={message} onChange={(e) => setMessage(e.target.value)} aria-label="Note" />
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} /> Visible to customer</label>
                    <Button size="sm" disabled={!message.trim()} loading={act.busy === 'note'} onClick={async () => { const r = await act.run('note', () => api.post<JobDetail>(`/jobs/${id}/notes`, { message, isPublic })); if (r) { set(r); setMessage(''); } }}><MessageSquarePlus className="size-4" /> Add</Button>
                  </div>
                </div>
              )}
              <ol className="divide-y divide-slate-100">
                {job.activities.map((a) => (
                  <li key={a.id} className="flex gap-3 px-5 py-3">
                    <CheckCircle2 className={cn('mt-0.5 size-4 shrink-0', a.isPublic ? 'text-brand-600' : 'text-slate-300')} />
                    <div className="min-w-0 flex-1"><div className="text-sm">{a.message}</div><div className="text-xs text-slate-500">{dateTime(a.createdAt)}{!a.isPublic && ' · internal'}</div></div>
                  </li>
                ))}
              </ol>
            </Card>
          )}
          {tab === 'photos' && (
            <Card className="space-y-4 p-5">
              {(job.canWork || manager) && !finished && (
                <div className="space-y-3 rounded-lg bg-slate-50 p-4">
                  <div className="flex flex-wrap items-end gap-3">
                    <Field label="Stage" className="w-48">{(fid) => <Select id={fid} value={photoContext} onChange={(e) => setPhotoContext(e.target.value)}><option value="RECEIVING">Receiving</option><option value="WORK">During work</option><option value="COMPLETION">Completion</option><option value="OTHER">Other</option></Select>}</Field>
                  </div>
                  <PhotoUploader value={photos} onChange={setPhotos} context={photoContext} />
                  {!!photos.length && <Button size="sm" loading={act.busy === 'attach'} onClick={async () => { const r = await act.run('attach', () => api.post<JobDetail>(`/jobs/${id}/attachments`, { attachmentIds: photos.map((p) => p.id), context: photoContext })); if (r) { set(r); setPhotos([]); } }}>Save {photos.length} file{photos.length === 1 ? '' : 's'} to job</Button>}
                </div>
              )}
              {!job.attachments.length ? <p className="py-6 text-center text-sm text-slate-500">No photos yet.</p> : (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {job.attachments.map((a) => (
                    <a key={a.id} href={`/api/v1/files/${a.id}`} target="_blank" rel="noreferrer" className="group relative aspect-square overflow-hidden rounded-lg bg-slate-100">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {a.kind === 'PHOTO' ? <img src={`/api/v1/files/${a.id}`} alt={a.fileName} className="size-full object-cover" /> : <span className="grid size-full place-items-center text-xs">Video</span>}
                      <span className="absolute inset-x-0 bottom-0 bg-black/50 px-1 py-0.5 text-[10px] text-white">{statusLabel(a.context ?? 'OTHER')}</span>
                    </a>
                  ))}
                </div>
              )}
            </Card>
          )}
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader title="Customer & equipment" />
            <div className="space-y-3 p-5 text-sm">
              <div>
                {variant === 'workshop' && can('customers.read') ? <Link href={`/workshop/customers/${job.customer.id}`} className="font-semibold text-brand-700">{job.customer.name}</Link> : <div className="font-semibold">{job.customer.name}</div>}
                <a href={`tel:${job.customer.mobile}`} className="mt-1 flex items-center gap-1.5 text-brand-700"><Phone className="size-3.5" /> {job.customer.mobile}</a>
                {job.serviceLocation && <div className="text-slate-600">{job.serviceLocation}</div>}
              </div>
              <div className="border-t border-slate-100 pt-3">
                <div className="font-medium">{equipmentName(job.equipment)}</div>
                <div className="text-slate-500">{job.equipment.code}{job.equipment.serialNumber ? ` · S/N ${job.equipment.serialNumber}` : ''}</div>
                {job.equipment.meterReading != null && <div className="text-slate-500">Meter: {job.equipment.meterReading.toLocaleString()}</div>}
              </div>
              <div className="flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
                <Badge tone={PRIORITY_TONE[job.priority]}>{statusLabel(job.priority)} priority</Badge>
                <Badge>{METHOD_LABELS[job.serviceMethod]}</Badge>
                {job.isWarrantyJob && <Badge tone="amber"><ShieldCheck className="mr-1 size-3" />Warranty job</Badge>}
              </div>
              <div className="text-slate-500">Received {dateTime(job.receivedAt)}{job.expectedCompletionAt ? ` · due ${date(job.expectedCompletionAt)}` : ''}</div>
              {job.serviceRequest && variant === 'workshop' && <Link href={`/workshop/requests/${job.serviceRequest.id}`} className="block text-brand-700">Request {job.serviceRequest.number}</Link>}
            </div>
          </Card>
          <Card>
            <CardHeader title="Technicians" actions={manager && !finished ? <Button size="sm" variant="ghost" onClick={() => setAssignOpen(true)}><UserPlus className="size-4" /> Assign</Button> : undefined} />
            <ul className="divide-y divide-slate-100">
              {!job.assignments.length && <li className="px-5 py-4 text-sm text-slate-500">Nobody assigned yet.</li>}
              {job.assignments.map((a) => (
                <li key={a.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                  <span className="size-2.5 rounded-full" style={{ background: a.technician.color }} />
                  <span className="flex-1">{a.technician.displayName}{a.isLead && <span className="ml-1 text-xs text-slate-500">(lead)</span>}<div className="text-xs text-slate-500">{a.acceptedAt ? `Accepted ${dateTime(a.acceptedAt)}` : 'Not yet accepted'}</div></span>
                  {manager && !finished && <button className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-red-600" aria-label={`Remove ${a.technician.displayName}`} onClick={() => act.run('unassign', () => api.del<JobDetail>(`/jobs/${id}/assignments/${a.technician.id}`)).then((r) => r && set(r))}><X className="size-4" /></button>}
                </li>
              ))}
            </ul>
            {pendingMine && !finished && <div className="border-t border-slate-100 p-4"><Button className="w-full" loading={act.busy === 'accept'} onClick={() => act.run('accept', () => api.post<JobDetail>(`/jobs/${id}/accept`)).then((r) => r && set(r))}>Accept this job</Button></div>}
          </Card>
          {variant === 'workshop' && can('invoices.read') && job.status !== 'CANCELLED' && (
            <Card>
              <CardHeader title="Billing" actions={can('invoices.write') && !job.invoices.some((i) => i.status !== 'VOID') ? (
                <Button size="sm" loading={act.busy === 'invoice'} onClick={async () => { const inv = await act.run('invoice', () => api.post<{ id: string }>(`/jobs/${id}/invoice`)); if (inv) router.push(`/workshop/invoices/${inv.id}`); }}><Receipt className="size-4" /> Create invoice</Button>
              ) : undefined} />
              {!job.invoices.length ? <p className="px-5 pb-4 text-sm text-slate-500">No invoice yet. It is built from the approved quotation and the parts used.</p> : (
                <ul className="divide-y divide-slate-100">
                  {job.invoices.map((inv) => (
                    <li key={inv.id}><Link href={`/workshop/invoices/${inv.id}`} className="flex items-center justify-between px-5 py-3 text-sm hover:bg-slate-50">
                      <span><span className="font-medium">{inv.number ?? 'Draft invoice'}</span><div className="text-xs text-slate-500">{money(inv.total, inv.currency)} · balance {money(inv.balance, inv.currency)}</div></span>
                      <StatusBadge status={inv.status === 'ISSUED' ? inv.paymentStatus : inv.status} />
                    </Link></li>
                  ))}
                </ul>
              )}
            </Card>
          )}
          {!!job.warranties.length && (
            <Card>
              <CardHeader title="Warranty" />
              <ul className="divide-y divide-slate-100">
                {job.warranties.map((w) => (
                  <li key={w.id} className="px-5 py-3 text-sm">
                    <div className="flex items-center justify-between"><span className="font-medium">{statusLabel(w.type)} warranty</span><StatusBadge status={w.status} /></div>
                    <div className="text-xs text-slate-500">{date(w.startsOn)} – {date(w.endsOn)}</div>
                    <div className="mt-1 text-xs text-slate-600">{w.coveredComponents}</div>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {!!job.history.length && (
            <Card>
              <CardHeader title="Status history" />
              <ol className="space-y-2 p-5">
                {job.history.map((h, i) => <li key={i} className="text-sm"><span className="font-medium">{statusLabel(h.toStatus)}</span><div className="text-xs text-slate-500">{dateTime(h.createdAt)}{h.note ? ` · ${h.note}` : ''}</div></li>)}
              </ol>
            </Card>
          )}
          {variant === 'workshop' && !!job.serviceHistory.length && (
            <Card>
              <CardHeader title="Previous jobs on this equipment" />
              <ul className="divide-y divide-slate-100">
                {job.serviceHistory.map((h) => <li key={h.id}><Link href={`/workshop/jobs/${h.id}`} className="block px-5 py-2.5 text-sm hover:bg-slate-50"><span className="font-medium">{h.number}</span> · {h.service.name}<div className="text-xs text-slate-500">{date(h.receivedAt)} · {statusLabel(h.status)}</div></Link></li>)}
              </ul>
            </Card>
          )}
        </div>
      </div>

      <Modal open={!!moveTo} onClose={() => setMoveTo(null)} size="sm" title={moveTo ? ACTION_LABEL[moveTo] ?? statusLabel(moveTo) : ''} footer={
        <><Button variant="ghost" onClick={() => setMoveTo(null)}>Back</Button><Button variant={moveTo === 'CANCELLED' ? 'danger' : 'primary'} loading={act.busy === 'move'} onClick={doMove}>Confirm</Button></>
      }>
        <div className="space-y-4">
          {act.error && <Alert tone="error">{act.error}</Alert>}
          {moveTo && NEEDS_NOTE[moveTo]?.handover && <Field label="Handed over to" required error={act.fieldErrors.handoverTo}>{(fid) => <Input id={fid} value={handoverTo} onChange={(e) => setHandoverTo(e.target.value)} />}</Field>}
          <Field label={moveTo ? NEEDS_NOTE[moveTo]?.label ?? 'Note (optional)' : ''} required={!!(moveTo && NEEDS_NOTE[moveTo]?.required)} error={act.fieldErrors.note}>{(fid) => <Textarea id={fid} rows={3} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
        </div>
      </Modal>

      <Modal open={assignOpen} onClose={() => setAssignOpen(false)} size="sm" title="Assign technician">
        <ul className="divide-y divide-slate-100">
          {(techs ?? []).filter((t) => t.isActive && !job.assignments.some((a) => a.technician.id === t.id)).map((t) => (
            <li key={t.id} className="flex items-center justify-between py-2.5">
              <div><div className="text-sm font-medium">{t.displayName}</div><div className="text-xs text-slate-500">{t.skills.map((s) => s.skill.name).join(', ') || 'No skills'} · {t._count.assignments} open jobs</div></div>
              <Button size="sm" variant="secondary" loading={act.busy === `a${t.id}`} onClick={async () => { const r = await act.run(`a${t.id}`, () => api.post<JobDetail>(`/jobs/${id}/assignments`, { technicianId: t.id, isLead: !job.assignments.length })); if (r) { set(r); setAssignOpen(false); } }}>Assign</Button>
            </li>
          ))}
        </ul>
      </Modal>
    </>
  );
}
