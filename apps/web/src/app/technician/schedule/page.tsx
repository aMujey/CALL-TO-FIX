'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { MapPin, Phone } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { dayLabel, equipmentName, METHOD_LABELS, time, todayInTz } from '@/lib/format';
import { addDaysStr } from '@/lib/dates';
import { zonedIso } from '@/lib/use-action';
import type { CalendarAppointment } from '@/lib/workshop-types';
import { Card, EmptyState, ErrorState, PageHeader, Spinner, StatusBadge } from '@/components/ui';

export default function SchedulePage() {
  const { me } = useAuth();
  const today = todayInTz();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['my-schedule', today],
    queryFn: () => api.get<CalendarAppointment[]>('/appointments', { from: zonedIso(today, '00:00'), to: zonedIso(addDaysStr(today, 14), '00:00'), technicianId: me.technicianId }),
  });
  if (isLoading) return <Spinner />;
  if (error || !data) return <ErrorState error={error} retry={refetch} />;
  const days = [...new Set(data.map((a) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Indian/Maldives' }).format(new Date(a.startsAt))))];
  return (
    <>
      <PageHeader title="My schedule" description="Next two weeks" />
      {!data.length ? <EmptyState title="No appointments booked" /> : days.map((d) => (
        <section key={d} className="mb-5">
          <h2 className="mb-2 text-sm font-semibold text-slate-600">{d === today ? 'Today' : dayLabel(d)}</h2>
          <div className="space-y-2">
            {data.filter((a) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Indian/Maldives' }).format(new Date(a.startsAt)) === d).map((a) => (
              <Card key={a.id} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div><div className="font-semibold">{time(a.startsAt)}–{time(a.endsAt)} · {a.serviceRequest.service.name}</div><div className="text-sm text-slate-600">{equipmentName(a.serviceRequest.equipment)} · {METHOD_LABELS[a.serviceMethod]}</div></div>
                  <StatusBadge status={a.status} />
                </div>
                <div className="mt-2 flex flex-wrap gap-3 text-sm">
                  <span>{a.customer.name}</span>
                  <a href={`tel:${a.customer.mobile}`} className="flex items-center gap-1 text-brand-700"><Phone className="size-3.5" />{a.customer.mobile}</a>
                  {a.serviceRequest.serviceLocation && <a target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a.serviceRequest.serviceLocation)}`} className="flex items-center gap-1 text-brand-700"><MapPin className="size-3.5" />{a.serviceRequest.serviceLocation}</a>}
                </div>
                {a.serviceRequest.jobCard && <Link href={`/technician/jobs/${a.serviceRequest.jobCard.id}`} className="mt-2 inline-block text-sm font-semibold text-brand-700">Open job {a.serviceRequest.jobCard.number}</Link>}
              </Card>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
