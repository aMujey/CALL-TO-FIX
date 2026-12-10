'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Circle } from 'lucide-react';
import { api } from '@/lib/api';
import { cn, date, dateTime, equipmentName, money, statusLabel } from '@/lib/format';
import type { JobDetail } from '@/lib/workshop-types';
import { Alert, ButtonLink, Card, CardHeader, DescriptionList, ErrorState, PageHeader, Spinner, StatusBadge } from '@/components/ui';

const STEPS = ['EQUIPMENT_RECEIVED', 'INSPECTION_IN_PROGRESS', 'AWAITING_CUSTOMER_APPROVAL', 'REPAIR_IN_PROGRESS', 'TESTING', 'READY_FOR_COLLECTION', 'DELIVERED'];
const STEP_LABEL: Record<string, string> = { EQUIPMENT_RECEIVED: 'Received', INSPECTION_IN_PROGRESS: 'Inspection', AWAITING_CUSTOMER_APPROVAL: 'Your approval', REPAIR_IN_PROGRESS: 'Repair', TESTING: 'Testing & quality check', READY_FOR_COLLECTION: 'Ready', DELIVERED: 'Delivered' };
const STEP_OF: Record<string, string> = { AWAITING_INSPECTION: 'EQUIPMENT_RECEIVED', AWAITING_QUOTATION: 'INSPECTION_IN_PROGRESS', AWAITING_SPARE_PARTS: 'REPAIR_IN_PROGRESS', QUALITY_CHECK: 'TESTING', CLOSED: 'DELIVERED' };

export default function MyJobPage() {
  const { id } = useParams<{ id: string }>();
  const { data: job, isLoading, error, refetch } = useQuery({ queryKey: ['my-job', id], queryFn: () => api.get<JobDetail>(`/portal/jobs/${id}`) });
  if (isLoading) return <Spinner />;
  if (error || !job) return <ErrorState error={error} retry={refetch} />;
  const current = STEPS.indexOf(STEP_OF[job.status] ?? job.status);
  const pending = job.quotations.find((q) => q.status === 'SENT');
  const inspection = job.inspections.find((i) => i.completedAt);
  return (
    <>
      <PageHeader title={equipmentName(job.equipment)} description={`${job.number} · ${job.service.name}`} back={{ href: '/portal/jobs', label: 'My repairs' }} actions={<StatusBadge status={job.status} className="text-sm" />} />
      {pending && (
        <Alert tone="warning" className="mb-5" title="Your approval is needed">
          Quotation {pending.number} totals {money(pending.total, pending.currency)}. <Link className="font-semibold underline" href={`/portal/quotations/${pending.id}`}>Review and respond</Link>
        </Alert>
      )}
      {job.status === 'READY_FOR_COLLECTION' && <Alert tone="success" className="mb-5" title="Ready for collection">Your equipment is ready. Please bring your job number {job.number}.</Alert>}
      {job.status === 'CANCELLED' ? <Alert tone="warning" className="mb-5">This job was cancelled.</Alert> : (
        <Card className="mb-6 overflow-x-auto p-5">
          <ol className="flex min-w-max items-start gap-0">
            {STEPS.map((s, i) => (
              <li key={s} className="flex items-center">
                <div className="flex w-24 flex-col items-center text-center">
                  {i <= current ? <CheckCircle2 className={cn('size-6', i === current ? 'text-brand-600' : 'text-emerald-600')} /> : <Circle className="size-6 text-slate-300" />}
                  <span className={cn('mt-1 text-xs', i === current ? 'font-semibold text-brand-700' : 'text-slate-500')}>{STEP_LABEL[s]}</span>
                </div>
                {i < STEPS.length - 1 && <div className={cn('mb-5 h-0.5 w-8', i < current ? 'bg-emerald-500' : 'bg-slate-200')} />}
              </li>
            ))}
          </ol>
          {job.status === 'AWAITING_SPARE_PARTS' && <p className="mt-3 text-sm text-amber-700">We are waiting for spare parts. We will update you when they arrive.</p>}
        </Card>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {inspection && (
            <Card>
              <CardHeader title="Inspection result" description={dateTime(inspection.completedAt)} />
              <div className="p-5 text-sm"><p className="whitespace-pre-line">{inspection.summary}</p></div>
            </Card>
          )}
          {!!job.quotations.length && (
            <Card>
              <CardHeader title="Quotations" />
              <ul className="divide-y divide-slate-100">
                {job.quotations.map((q) => <li key={q.id}><Link href={`/portal/quotations/${q.id}`} className="flex items-center justify-between px-5 py-3 hover:bg-slate-50"><span className="text-sm font-medium">{q.number} v{q.version}</span><span className="flex items-center gap-3 text-sm">{money(q.total, q.currency)} <StatusBadge status={q.status} /></span></Link></li>)}
              </ul>
            </Card>
          )}
          {!!job.invoices.length && (
            <Card>
              <CardHeader title="Invoice" />
              <ul className="divide-y divide-slate-100">
                {job.invoices.map((i) => <li key={i.id}><Link href={`/portal/invoices/${i.id}`} className="flex items-center justify-between px-5 py-3 hover:bg-slate-50"><span className="text-sm font-medium">{i.number}</span><span className="flex items-center gap-3 text-sm">{money(i.total, i.currency)} <StatusBadge status={i.paymentStatus} /></span></Link></li>)}
              </ul>
            </Card>
          )}
          {!!job.warranties.length && (
            <Card>
              <CardHeader title="Warranty" />
              <ul className="divide-y divide-slate-100">
                {job.warranties.map((w) => <li key={w.id} className="px-5 py-3 text-sm"><div className="flex justify-between"><span className="font-medium">{w.type === 'LABOUR' ? 'Workmanship' : w.type === 'PART' ? 'Parts' : 'Package'} warranty until {date(w.endsOn)}</span><StatusBadge status={w.status} /></div><div className="text-xs text-slate-500">{w.coveredComponents}</div></li>)}
              </ul>
            </Card>
          )}
          {job.workPerformed && <Card><CardHeader title="Work performed" /><p className="whitespace-pre-line p-5 text-sm">{job.workPerformed}</p></Card>}
          <Card>
            <CardHeader title="Updates" />
            <ol className="divide-y divide-slate-100">
              {job.activities.map((a) => <li key={a.id} className="px-5 py-3"><div className="text-sm">{a.message}</div><div className="text-xs text-slate-500">{dateTime(a.createdAt)}</div></li>)}
            </ol>
          </Card>
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Details" />
            <div className="p-5">
              <DescriptionList cols={1} items={[
                { label: 'Received', value: dateTime(job.receivedAt) },
                { label: 'Expected completion', value: job.expectedCompletionAt ? date(job.expectedCompletionAt) : 'We will confirm after inspection' },
                { label: 'Technician', value: job.assignments.map((a) => a.technician.displayName).join(', ') || 'Being assigned' },
                { label: 'Status', value: statusLabel(job.status) },
                ...(job.handoverAt ? [{ label: 'Handed over', value: `${dateTime(job.handoverAt)} to ${job.handoverTo}` }] : []),
              ]} />
            </div>
          </Card>
          {!!job.attachments.length && (
            <Card>
              <CardHeader title="Photos" />
              <div className="grid grid-cols-3 gap-2 p-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {job.attachments.filter((a) => a.kind === 'PHOTO').map((a) => <a key={a.id} href={`/api/v1/files/${a.id}`} target="_blank" rel="noreferrer"><img src={`/api/v1/files/${a.id}`} alt={a.fileName} className="aspect-square w-full rounded-lg object-cover" /></a>)}
              </div>
            </Card>
          )}
          <ButtonLink variant="secondary" className="w-full" href={`/portal/equipment/${job.equipment.id}`}>View equipment history</ButtonLink>
        </div>
      </div>
    </>
  );
}
