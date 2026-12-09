'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { api } from '@/lib/api';
import { cn, METHOD_LABELS, time, todayInTz } from '@/lib/format';
import { addDaysStr } from '@/lib/dates';
import { zonedIso } from '@/lib/use-action';
import type { CalendarAppointment } from '@/lib/workshop-types';
import { useTechnicians } from '@/components/workshop/schedule-modal';
import { Button, Card, ErrorState, PageHeader, Select, Spinner, StatusBadge, Tabs } from '@/components/ui';

type View = 'day' | 'week' | 'month';
const DAY_START = 7;
const DAY_END = 19;
const HOUR_PX = 56;

const weekday = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay();
const fmtDay = (d: string, opts: Intl.DateTimeFormatOptions) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', ...opts });
/** Local (Maldives) date and minutes-of-day for an ISO instant. */
function local(iso: string) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Indian/Maldives', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(iso));
  const g = (t: string) => p.find((x) => x.type === t)!.value;
  return { date: `${g('year')}-${g('month')}-${g('day')}`, minutes: (Number(g('hour')) % 24) * 60 + Number(g('minute')) };
}

function range(view: View, anchor: string) {
  if (view === 'day') return { start: anchor, days: 1 };
  if (view === 'week') { const s = addDaysStr(anchor, -((weekday(anchor) + 1) % 7)); return { start: s, days: 7 }; } // weeks start Saturday
  const first = `${anchor.slice(0, 8)}01`;
  const s = addDaysStr(first, -((weekday(first) + 1) % 7));
  return { start: s, days: 42 };
}

function ApptCard({ a, compact }: { a: CalendarAppointment; compact?: boolean }) {
  return (
    <Link href={`/workshop/requests/${a.serviceRequest.id}`} className={cn('block overflow-hidden rounded-md border-l-4 bg-white px-2 py-1 text-xs shadow-sm ring-1 ring-slate-200 hover:ring-brand-300', a.status === 'PROPOSED' && 'opacity-70 [background-image:repeating-linear-gradient(45deg,transparent,transparent_6px,rgba(148,163,184,.12)_6px,rgba(148,163,184,.12)_12px)]')} style={{ borderLeftColor: a.technician?.color ?? '#94a3b8' }}>
      <div className="font-semibold">{time(a.startsAt)} {a.customer.name}</div>
      {!compact && <div className="truncate text-slate-600">{a.serviceRequest.service.name} · {METHOD_LABELS[a.serviceMethod]}</div>}
      {!compact && <div className="truncate text-slate-500">{a.technician?.displayName ?? 'Unassigned'} · {a.status === 'PROPOSED' ? 'proposed' : a.status.toLowerCase().replace('_', ' ')}</div>}
    </Link>
  );
}

export default function CalendarPage() {
  const [view, setView] = useState<View>('week');
  const [anchor, setAnchor] = useState(todayInTz());
  const [tech, setTech] = useState('');
  const { data: techs } = useTechnicians();
  const r = range(view, anchor);
  const end = addDaysStr(r.start, r.days);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['calendar', r.start, r.days, tech],
    queryFn: () => api.get<CalendarAppointment[]>('/appointments', { from: zonedIso(r.start, '00:00'), to: zonedIso(end, '00:00'), technicianId: tech || undefined }),
  });
  const byDay = useMemo(() => {
    const m = new Map<string, CalendarAppointment[]>();
    for (const a of data ?? []) { const d = local(a.startsAt).date; m.set(d, [...(m.get(d) ?? []), a]); }
    return m;
  }, [data]);
  const step = (n: number) => setAnchor(view === 'day' ? addDaysStr(anchor, n) : view === 'week' ? addDaysStr(anchor, 7 * n) : (() => { const d = new Date(`${anchor.slice(0, 8)}01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); })());
  const today = todayInTz();
  const title = view === 'day' ? fmtDay(anchor, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : view === 'week' ? `${fmtDay(r.start, { day: 'numeric', month: 'short' })} – ${fmtDay(addDaysStr(r.start, 6), { day: 'numeric', month: 'short', year: 'numeric' })}` : fmtDay(anchor, { month: 'long', year: 'numeric' });
  const activeTechs = (techs ?? []).filter((t) => t.isActive && (!tech || t.id === tech));

  return (
    <>
      <PageHeader title="Booking calendar" description="Confirmed appointments are solid, proposed ones are striped." />
      <Card className="mb-4 flex flex-col gap-3 p-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => step(-1)} aria-label="Previous"><ChevronLeft className="size-4" /></Button>
          <Button size="sm" variant="secondary" onClick={() => setAnchor(today)}>Today</Button>
          <Button size="sm" variant="secondary" onClick={() => step(1)} aria-label="Next"><ChevronRight className="size-4" /></Button>
          <span className="ml-2 font-semibold">{title}</span>
        </div>
        <div className="flex items-center gap-3">
          <Select aria-label="Technician" value={tech} onChange={(e) => setTech(e.target.value)} className="w-48">
            <option value="">All technicians</option>
            {techs?.filter((t) => t.isActive).map((t) => <option key={t.id} value={t.id}>{t.displayName}</option>)}
          </Select>
          <Tabs value={view} onChange={setView} tabs={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} />
        </div>
      </Card>
      {isLoading ? <Spinner /> : error ? <ErrorState error={error} retry={refetch} /> : view === 'day' ? (
        <Card className="overflow-x-auto">
          <div className="flex min-w-max">
            <div className="w-14 shrink-0 border-r border-slate-100 pt-10">
              {Array.from({ length: DAY_END - DAY_START }, (_, i) => <div key={i} style={{ height: HOUR_PX }} className="pr-2 text-right text-[11px] text-slate-400">{String(DAY_START + i).padStart(2, '0')}:00</div>)}
            </div>
            {[...activeTechs.map((t) => ({ id: t.id, name: t.displayName, color: t.color })), ...(tech ? [] : [{ id: '', name: 'Unassigned', color: '#94a3b8' }])].map((col) => {
              const items = (byDay.get(anchor) ?? []).filter((a) => (a.technician?.id ?? '') === col.id);
              if (col.id === '' && !items.length) return null;
              return (
                <div key={col.id || 'none'} className="w-56 shrink-0 border-r border-slate-100">
                  <div className="flex h-10 items-center gap-2 border-b border-slate-100 px-3 text-sm font-semibold"><span className="size-2.5 rounded-full" style={{ background: col.color }} />{col.name}</div>
                  <div className="relative" style={{ height: (DAY_END - DAY_START) * HOUR_PX }}>
                    {Array.from({ length: DAY_END - DAY_START }, (_, i) => <div key={i} className="border-b border-dashed border-slate-100" style={{ height: HOUR_PX }} />)}
                    {items.map((a) => {
                      const s = local(a.startsAt).minutes;
                      const e = local(a.endsAt).minutes;
                      const top = Math.max(0, ((s - DAY_START * 60) / 60) * HOUR_PX);
                      const h = Math.max(28, ((e - s) / 60) * HOUR_PX - 2);
                      return <div key={a.id} className="absolute inset-x-1" style={{ top, height: h }}><ApptCard a={a} /></div>;
                    })}
                  </div>
                </div>
              );
            })}
            {!activeTechs.length && <div className="p-10 text-sm text-slate-500">No technicians set up yet.</div>}
          </div>
        </Card>
      ) : view === 'week' ? (
        <div className="grid gap-3 md:grid-cols-7">
          {Array.from({ length: 7 }, (_, i) => addDaysStr(r.start, i)).map((d) => (
            <Card key={d} className={cn('min-h-40 p-2', d === today && 'ring-2 ring-brand-300')}>
              <button className="mb-2 w-full text-left text-xs font-semibold uppercase text-slate-500 hover:text-brand-700" onClick={() => { setAnchor(d); setView('day'); }}>{fmtDay(d, { weekday: 'short', day: 'numeric', month: 'short' })}</button>
              <div className="space-y-1.5">
                {(byDay.get(d) ?? []).map((a) => <ApptCard key={a.id} a={a} />)}
                {!(byDay.get(d) ?? []).length && <div className="py-4 text-center text-xs text-slate-400">—</div>}
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50 text-center text-xs font-semibold uppercase text-slate-500">
            {['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map((w) => <div key={w} className="py-2">{w}</div>)}
          </div>
          <div className="grid grid-cols-7">
            {Array.from({ length: 42 }, (_, i) => addDaysStr(r.start, i)).map((d) => {
              const items = byDay.get(d) ?? [];
              const inMonth = d.slice(0, 7) === anchor.slice(0, 7);
              return (
                <button key={d} onClick={() => { setAnchor(d); setView('day'); }} className={cn('min-h-24 border-b border-r border-slate-100 p-1.5 text-left align-top hover:bg-slate-50', !inMonth && 'bg-slate-50/60 text-slate-400')}>
                  <div className={cn('mb-1 text-xs font-semibold', d === today && 'inline-grid size-5 place-items-center rounded-full bg-brand-600 text-white')}>{Number(d.slice(8))}</div>
                  {items.slice(0, 3).map((a) => <div key={a.id} className="mb-0.5 truncate rounded px-1 text-[11px]" style={{ background: `${a.technician?.color ?? '#94a3b8'}22` }}>{time(a.startsAt)} {a.customer.name}</div>)}
                  {items.length > 3 && <div className="text-[11px] text-slate-500">+{items.length - 3} more</div>}
                </button>
              );
            })}
          </div>
        </Card>
      )}
      {view !== 'month' && !!data?.length && (
        <p className="mt-3 text-xs text-slate-500">{data.length} appointment{data.length === 1 ? '' : 's'} in view. <StatusBadge status="CONFIRMED" /> solid · <StatusBadge status="PROPOSED" /> striped</p>
      )}
    </>
  );
}
