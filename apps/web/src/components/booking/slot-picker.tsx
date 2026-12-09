'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { api } from '@/lib/api';
import type { Availability } from '@/lib/types';
import { addDaysStr } from '@/lib/dates';
import { cn, dayLabel, time, todayInTz } from '@/lib/format';
import { Alert, Button, Spinner } from '@/components/ui';

const WINDOW = 7;

export function SlotPicker({ serviceId, serviceMethod, island, value, onChange }: { serviceId: string; serviceMethod: string; island?: string; value: string | null; onChange: (start: string | null) => void }) {
  const [from, setFrom] = useState(() => todayInTz());
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['availability', serviceId, serviceMethod, island, from],
    queryFn: () => api.get<Availability>('/booking/availability', { serviceId, serviceMethod, island, from, days: WINDOW }),
  });
  const day = useMemo(() => {
    if (!data) return null;
    return data.days.find((d) => d.date === selectedDay) ?? data.days.find((d) => d.slots.length) ?? data.days[0] ?? null;
  }, [data, selectedDay]);

  if (isLoading) return <Spinner label="Checking available times…" />;
  if (error) return <Alert tone="error">Could not load available times. <button className="underline" onClick={() => refetch()}>Retry</button></Alert>;
  if (!data) return null;
  const today = todayInTz();

  return (
    <div>
      <div className="flex items-center gap-2">
        <Button size="sm" variant="secondary" aria-label="Earlier dates" disabled={from <= today} onClick={() => { const p = addDaysStr(from, -WINDOW); setFrom(p < today ? today : p); setSelectedDay(null); }}>
          <ChevronLeft className="size-4" />
        </Button>
        <div className="grid flex-1 grid-cols-4 gap-2 sm:grid-cols-7">
          {data.days.map((d) => (
            <button
              key={d.date}
              type="button"
              onClick={() => setSelectedDay(d.date)}
              disabled={d.closed}
              className={cn(
                'rounded-lg border px-1 py-2 text-center text-xs font-medium',
                day?.date === d.date ? 'border-brand-600 bg-brand-600 text-white' : d.closed || !d.slots.length ? 'border-slate-200 bg-slate-50 text-slate-400' : 'border-slate-300 bg-white text-slate-700 hover:border-brand-400',
              )}
            >
              {dayLabel(d.date)}
              <div className={cn('mt-0.5 text-[10px]', day?.date === d.date ? 'text-brand-100' : 'text-slate-400')}>{d.closed ? d.reason ?? 'Closed' : `${d.slots.length} slots`}</div>
            </button>
          ))}
        </div>
        <Button size="sm" variant="secondary" aria-label="Later dates" onClick={() => { setFrom(addDaysStr(from, WINDOW)); setSelectedDay(null); }}>
          <ChevronRight className="size-4" />
        </Button>
      </div>
      <div className={cn('mt-4', isFetching && 'opacity-60')}>
        {!data.days.length ? (
          <p className="rounded-lg bg-slate-50 p-4 text-center text-sm text-slate-500">No dates available in this range.</p>
        ) : !day || !day.slots.length ? (
          <p className="rounded-lg bg-slate-50 p-4 text-center text-sm text-slate-500">{day?.reason ?? 'No times available on this day.'} Try another date.</p>
        ) : (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {day.slots.map((s) => (
              <button
                key={s.start}
                type="button"
                onClick={() => onChange(value === s.start ? null : s.start)}
                className={cn('rounded-lg border py-2 text-sm font-semibold', value === s.start ? 'border-accent-500 bg-accent-500 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-accent-400')}
                aria-pressed={value === s.start}
              >
                {time(s.start)}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
