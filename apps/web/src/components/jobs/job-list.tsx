'use client';

import Link from 'next/link';
import { cn, date, equipmentName, statusLabel } from '@/lib/format';
import { PRIORITY_TONE, type JobListItem } from '@/lib/workshop-types';
import { Badge, DataTable, StatusBadge } from '@/components/ui';

const overdue = (j: JobListItem) => !!j.expectedCompletionAt && new Date(j.expectedCompletionAt) < new Date() && !['READY_FOR_COLLECTION', 'DELIVERED', 'CLOSED', 'CANCELLED'].includes(j.status);

export function JobTable({ rows, base }: { rows: JobListItem[]; base: string }) {
  return (
    <DataTable rows={rows} rowHref={(j) => `${base}/${j.id}`} columns={[
      { key: 'n', header: 'Job card', cell: (j) => <Link href={`${base}/${j.id}`} className="font-semibold text-brand-700">{j.number}</Link> },
      { key: 'c', header: 'Customer', cell: (j) => <div><div className="font-medium">{j.customer.name}</div><div className="text-xs text-slate-500">{j.customer.mobile}</div></div> },
      { key: 'e', header: 'Equipment / service', cell: (j) => <div><div>{equipmentName(j.equipment)}</div><div className="text-xs text-slate-500">{j.service.name}</div></div> },
      { key: 't', header: 'Technician', hideSm: true, cell: (j) => j.assignments.length ? j.assignments.map((a) => <div key={a.technician.id} className="flex items-center gap-1.5 text-xs"><span className="size-2 rounded-full" style={{ background: a.technician.color }} />{a.technician.displayName}</div>) : <span className="text-xs text-slate-400">Unassigned</span> },
      { key: 'd', header: 'Due', hideSm: true, cell: (j) => <span className={cn('text-xs', overdue(j) && 'font-semibold text-red-600')}>{j.expectedCompletionAt ? date(j.expectedCompletionAt) : '—'}{overdue(j) && ' · overdue'}</span> },
      { key: 's', header: 'Status', cell: (j) => <div className="flex flex-wrap gap-1"><StatusBadge status={j.status} />{j.priority !== 'NORMAL' && <Badge tone={PRIORITY_TONE[j.priority]}>{statusLabel(j.priority)}</Badge>}{j.isWarrantyJob && <Badge tone="amber">Warranty</Badge>}</div> },
    ]} />
  );
}

/** Mobile-friendly cards for the technician portal. */
export function JobCards({ rows, base, staff = false }: { rows: JobListItem[]; base: string; staff?: boolean }) {
  return (
    <ul className="space-y-3">
      {rows.map((j) => (
        <li key={j.id}>
          <Link href={`${base}/${j.id}`} className="block rounded-xl border border-slate-200 bg-white p-4 shadow-sm active:bg-slate-50">
            <div className="flex items-start justify-between gap-2">
              <div><div className="font-semibold">{equipmentName(j.equipment)}</div><div className="text-sm text-slate-600">{j.service.name}</div></div>
              <StatusBadge status={j.status} />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>{j.number}</span><span>·</span><span>{j.customer.name}</span>
              {j.priority !== 'NORMAL' && <Badge tone={PRIORITY_TONE[j.priority]}>{statusLabel(j.priority)}</Badge>}
              {overdue(j) && <Badge tone="red">Overdue</Badge>}
              {staff && j.assignments.some((a) => !a.acceptedAt) && <Badge tone="accent">New</Badge>}
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
