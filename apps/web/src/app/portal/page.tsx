'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CalendarClock, CalendarDays, CheckCircle2, ClipboardList, FileText, History, PackageCheck, PlusCircle, Receipt, Wrench } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { dateTime, date, equipmentName, METHOD_LABELS, money } from '@/lib/format';
import { Alert, Card, CardHeader, EmptyState, ErrorState, PageHeader, Spinner, StatCard, StatusBadge } from '@/components/ui';
import { buttonClass } from '@/components/ui/styles';

interface Summary {
  equipment: number;
  activeRequests: number;
  quotationsAwaiting: number;
  readyForCollection: { id: string; number: string; equipment: { name: string | null; brand: string; model: string } }[];
  outstanding: { count: number; amount: number };
  upcomingAppointments: { id: string; number: string; startsAt: string; status: string; serviceMethod: string; serviceRequest: { id: string; number: string; service: { name: string } } }[];
  maintenanceDue: { id: string; nextDueOn: string; equipment: { id: string; name: string | null; brand: string; model: string } }[];
}

const SHORTCUTS = [
  { href: '/portal/equipment/new', label: 'Register Equipment', icon: Wrench },
  { href: '/portal/request', label: 'Request Service', icon: PlusCircle },
  { href: '/portal/request', label: 'Book Appointment', icon: CalendarDays },
  { href: '/portal/equipment', label: 'My Equipment', icon: ClipboardList },
  { href: '/portal/history', label: 'Service History', icon: History },
  { href: '/portal/requests', label: 'My Bookings', icon: Receipt },
];

function Welcome() {
  const sp = useSearchParams();
  if (sp.get('welcome') !== '1') return null;
  return (
    <Alert tone="success" title="Your account is ready" className="mb-6">
      Start by registering your first equipment item, then request a service for it.
    </Alert>
  );
}

export default function PortalDashboard() {
  const { me } = useAuth();
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['portal-summary'], queryFn: () => api.get<Summary>('/portal/summary') });
  return (
    <>
      <PageHeader title={`Welcome, ${me.name.split(' ')[0]}`} description="Here is everything happening with your equipment." />
      <Suspense fallback={null}><Welcome /></Suspense>
      {isLoading ? <Spinner /> : error ? <ErrorState error={error} retry={refetch} /> : data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <StatCard label="Registered equipment" value={data.equipment} icon={<Wrench className="size-5" />} href="/portal/equipment" />
            <StatCard label="Active service requests" value={data.activeRequests} icon={<ClipboardList className="size-5" />} href="/portal/requests" tone="accent" />
            <StatCard label="Upcoming appointments" value={data.upcomingAppointments.length} icon={<CalendarClock className="size-5" />} href="/portal/requests" tone="green" />
            <StatCard label="Quotations awaiting approval" value={data.quotationsAwaiting} icon={<FileText className="size-5" />} tone={data.quotationsAwaiting ? 'accent' : 'slate'} />
            <StatCard label="Ready for collection" value={data.readyForCollection.length} icon={<PackageCheck className="size-5" />} tone={data.readyForCollection.length ? 'green' : 'slate'} />
            <StatCard label="Outstanding invoices" value={money(data.outstanding.amount)} hint={`${data.outstanding.count} invoice${data.outstanding.count === 1 ? '' : 's'}`} icon={<Receipt className="size-5" />} tone={data.outstanding.amount ? 'red' : 'slate'} />
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader title="Upcoming appointments" actions={<Link href="/portal/request" className={buttonClass('accent', 'sm')}>Book</Link>} />
              {data.upcomingAppointments.length === 0 ? (
                <EmptyState title="No upcoming appointments" description="Book a service and it will appear here." />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {data.upcomingAppointments.map((a) => (
                    <li key={a.id}>
                      <Link href={`/portal/requests/${a.serviceRequest.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50">
                        <div>
                          <div className="font-medium">{a.serviceRequest.service.name}</div>
                          <div className="text-sm text-slate-500">{dateTime(a.startsAt)} · {METHOD_LABELS[a.serviceMethod]}</div>
                        </div>
                        <StatusBadge status={a.status} label={a.status === 'PROPOSED' ? 'Please confirm' : undefined} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card>
              <CardHeader title="Quick actions" />
              <div className="grid grid-cols-2 gap-2 p-4">
                {SHORTCUTS.map((s) => (
                  <Link key={s.label} href={s.href} className="flex flex-col items-center gap-2 rounded-lg border border-slate-200 p-3 text-center text-xs font-medium text-slate-700 hover:border-brand-300 hover:bg-brand-50">
                    <s.icon className="size-5 text-brand-600" /> {s.label}
                  </Link>
                ))}
              </div>
            </Card>
          </div>

          {(data.readyForCollection.length > 0 || data.maintenanceDue.length > 0) && (
            <div className="mt-6 grid gap-6 lg:grid-cols-2">
              {data.readyForCollection.length > 0 && (
                <Card>
                  <CardHeader title="Ready for collection" />
                  <ul className="divide-y divide-slate-100">
                    {data.readyForCollection.map((j) => (
                      <li key={j.id} className="flex items-center gap-3 px-5 py-3"><CheckCircle2 className="size-5 text-emerald-600" />{equipmentName(j.equipment)} <span className="text-sm text-slate-500">· {j.number}</span></li>
                    ))}
                  </ul>
                </Card>
              )}
              {data.maintenanceDue.length > 0 && (
                <Card>
                  <CardHeader title="Maintenance reminders" description="Due within the next 30 days" />
                  <ul className="divide-y divide-slate-100">
                    {data.maintenanceDue.map((m) => (
                      <li key={m.id}>
                        <Link href={`/portal/equipment/${m.equipment.id}`} className="flex justify-between px-5 py-3 hover:bg-slate-50">
                          <span>{equipmentName(m.equipment)}</span>
                          <span className="text-sm text-slate-500">Due {date(m.nextDueOn)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
            </div>
          )}
        </>
      )}
    </>
  );
}
