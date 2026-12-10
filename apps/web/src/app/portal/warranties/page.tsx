'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { CalendarClock, ShieldCheck } from 'lucide-react';
import { api, type Page } from '@/lib/api';
import { date, statusLabel } from '@/lib/format';
import { ButtonLink, Card, CardHeader, EmptyState, ErrorState, Spinner, StatusBadge, PageHeader } from '@/components/ui';

interface Warranty { id: string; type: string; startsOn: string; endsOn: string; coveredComponents: string; conditions: string; status: string; equipmentName: string; jobCard: { id: string; number: string } }
interface Schedule { id: string; status: string; nextDueOn: string | null; nextDueMeter: number | null; meterUnit: string | null; lastServiceOn: string | null; isOverdue: boolean; equipmentName: string; intervalType: string; intervalValue: number; service: { id: string; name: string } | null; equipment: { id: string } }

export default function MyWarrantiesPage() {
  const w = useQuery({ queryKey: ['my-warranties'], queryFn: () => api.get<Page<Warranty>>('/portal/warranties', { pageSize: 100 }) });
  const m = useQuery({ queryKey: ['my-maintenance'], queryFn: () => api.get<Page<Schedule>>('/portal/maintenance', { pageSize: 100 }) });
  const due = (m.data?.items ?? []).filter((s) => s.status === 'ACTIVE' && (s.nextDueOn || s.nextDueMeter != null));
  return (
    <>
      <PageHeader title="Warranty & maintenance" description="What is covered, and when your equipment is next due for service" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title={<span className="flex items-center gap-2"><CalendarClock className="size-4" /> Upcoming maintenance</span>} />
          {m.isLoading ? <Spinner /> : m.error ? <ErrorState error={m.error} retry={m.refetch} /> : !due.length ? <EmptyState title="Nothing scheduled" description="After a service, the next due date appears here." /> : (
            <ul className="divide-y divide-slate-100">
              {due.map((s) => (
                <li key={s.id} className="flex items-center gap-3 px-5 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{s.service?.name}</div>
                    <div className="text-sm text-slate-500">{s.equipmentName}{s.lastServiceOn ? ` · last done ${date(s.lastServiceOn)}` : ''}</div>
                    <div className={s.isOverdue ? 'text-sm font-semibold text-red-700' : 'text-sm text-slate-700'}>Due {s.nextDueOn ? date(s.nextDueOn) : `at ${s.nextDueMeter?.toLocaleString()} ${s.meterUnit}`}{s.isOverdue ? ' (overdue)' : ''}</div>
                  </div>
                  {s.service && <ButtonLink size="sm" variant="secondary" href={`/portal/request?equipment=${s.equipment.id}&service=${s.service.id}`}>Book</ButtonLink>}
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title={<span className="flex items-center gap-2"><ShieldCheck className="size-4" /> Warranties</span>} />
          {w.isLoading ? <Spinner /> : w.error || !w.data ? <ErrorState error={w.error} retry={w.refetch} /> : !w.data.items.length ? <EmptyState title="No warranties yet" description="Repairs we deliver come with a warranty, shown here." /> : (
            <ul className="divide-y divide-slate-100">
              {w.data.items.map((x) => (
                <li key={x.id} className="px-5 py-3">
                  <div className="flex items-center justify-between gap-2"><span className="font-medium">{statusLabel(x.type)} warranty · {x.equipmentName}</span><StatusBadge status={x.status} /></div>
                  <div className="text-sm text-slate-500">{date(x.startsOn)} – {date(x.endsOn)} · <Link className="text-brand-700" href={`/portal/jobs/${x.jobCard.id}`}>job {x.jobCard.number}</Link></div>
                  <div className="mt-1 text-sm">{x.coveredComponents}</div>
                  {x.conditions && <div className="mt-1 text-xs text-slate-500">{x.conditions}</div>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
