'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CalendarDays, CheckCircle2, ClipboardList, Clock, Inbox, Package, Wallet } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn, METHOD_LABELS, money, statusLabel, time } from '@/lib/format';
import { Badge, ButtonLink, Card, CardHeader, EmptyState, ErrorState, PageHeader, Spinner, StatCard, StatusBadge } from '@/components/ui';
import { PRIORITY_TONE } from '@/lib/workshop-types';

interface Summary {
  today: string;
  currency: string;
  counts: Record<'newRequests' | 'pendingProposals' | 'todaysAppointments' | 'openJobs' | 'awaitingApproval' | 'awaitingParts' | 'qualityCheck' | 'readyForCollection' | 'overdueJobs' | 'lowStock' | 'unpaidInvoices', number>;
  money: { outstanding: number; collectedToday: number; collectedThisMonth: number };
  jobsByStatus: { status: string; count: number }[];
  appointments: { id: string; startsAt: string; endsAt: string; status: string; technician: { displayName: string; color: string } | null; serviceRequest: { id: string; number: string; serviceMethod: string; customer: { name: string }; service: { name: string } } }[];
  workload: { id: string; displayName: string; color: string; openJobs: number }[];
  recentRequests: { id: string; number: string; status: string; priority: string; createdAt: string; serviceMethod: string; customer: { name: string }; service: { name: string } }[];
}

export default function WorkshopDashboard() {
  const { can, me } = useAuth();
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['dashboard'], queryFn: () => api.get<Summary>('/dashboard'), enabled: can('dashboard.view'), refetchInterval: 60_000 });
  if (!can('dashboard.view')) return <EmptyState title={`Welcome, ${me.name}`} description="Use the menu to open the areas you have access to." />;
  if (isLoading) return <Spinner />;
  if (error || !data) return <ErrorState error={error} retry={refetch} />;
  const c = data.counts;
  const maxLoad = Math.max(1, ...data.workload.map((w) => w.openJobs));
  const totalOpen = data.jobsByStatus.reduce((s, j) => s + j.count, 0);

  return (
    <>
      <PageHeader title="Workshop dashboard" description={`Today, ${new Date(`${data.today}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}`}
        actions={can('requests.manage') ? <ButtonLink href="/workshop/requests/new">New request</ButtonLink> : undefined} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="New requests" value={c.newRequests} icon={<Inbox className="size-5" />} href="/workshop/requests?status=NEW" hint={c.pendingProposals ? `${c.pendingProposals} awaiting customer reply` : undefined} />
        <StatCard label="Today's appointments" value={c.todaysAppointments} icon={<CalendarDays className="size-5" />} href="/workshop/calendar" />
        <StatCard label="Open job cards" value={c.openJobs} icon={<ClipboardList className="size-5" />} href="/workshop/jobs" hint={c.overdueJobs ? `${c.overdueJobs} overdue` : undefined} tone={c.overdueJobs ? 'red' : 'brand'} />
        <StatCard label="Ready for collection" value={c.readyForCollection} icon={<CheckCircle2 className="size-5" />} href="/workshop/jobs?status=READY_FOR_COLLECTION" tone="green" />
        <StatCard label="Awaiting customer approval" value={c.awaitingApproval} icon={<Clock className="size-5" />} href="/workshop/jobs?status=AWAITING_CUSTOMER_APPROVAL" tone="accent" />
        <StatCard label="Awaiting spare parts" value={c.awaitingParts} icon={<Package className="size-5" />} href="/workshop/jobs?status=AWAITING_SPARE_PARTS" tone="slate" hint={c.lowStock ? `${c.lowStock} items low on stock` : undefined} />
        <StatCard label="Quality check pending" value={c.qualityCheck} icon={<AlertTriangle className="size-5" />} href="/workshop/jobs?status=QUALITY_CHECK" tone="slate" />
        <StatCard label="Outstanding invoices" value={money(data.money.outstanding, data.currency)} icon={<Wallet className="size-5" />} href={can('invoices.read') ? '/workshop/invoices' : undefined} hint={`${c.unpaidInvoices} unpaid · ${money(data.money.collectedThisMonth, data.currency)} collected this month`} tone="slate" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Today's schedule" actions={<Link href="/workshop/calendar" className="text-sm font-semibold text-brand-700">Open calendar</Link>} />
          {data.appointments.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">No appointments today.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.appointments.map((a) => (
                <li key={a.id}>
                  <Link href={`/workshop/requests/${a.serviceRequest.id}`} className="flex items-center gap-4 px-5 py-3 hover:bg-slate-50">
                    <div className="w-24 shrink-0 text-sm font-semibold tabular-nums">{time(a.startsAt)}–{time(a.endsAt)}</div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{a.serviceRequest.customer.name} · {a.serviceRequest.service.name}</div>
                      <div className="text-xs text-slate-500">{a.serviceRequest.number} · {METHOD_LABELS[a.serviceRequest.serviceMethod]}</div>
                    </div>
                    {a.technician && (
                      <span className="hidden items-center gap-1.5 text-xs text-slate-600 sm:flex">
                        <span className="size-2.5 rounded-full" style={{ background: a.technician.color }} />{a.technician.displayName}
                      </span>
                    )}
                    <StatusBadge status={a.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Technician workload" description="Open jobs assigned" />
          {data.workload.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-slate-500">No technicians yet.</p>
          ) : (
            <ul className="space-y-3 p-5">
              {data.workload.map((w) => (
                <li key={w.id}>
                  <div className="mb-1 flex justify-between text-sm"><span>{w.displayName}</span><span className="font-semibold tabular-nums">{w.openJobs}</span></div>
                  <div className="h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full" style={{ width: `${(w.openJobs / maxLoad) * 100}%`, background: w.color }} /></div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Requests to review" actions={<Link href="/workshop/requests" className="text-sm font-semibold text-brand-700">All requests</Link>} />
          {data.recentRequests.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">Nothing waiting for review.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.recentRequests.map((r) => (
                <li key={r.id}>
                  <Link href={`/workshop/requests/${r.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{r.customer.name} · {r.service.name}</div>
                      <div className="text-xs text-slate-500">{r.number} · {METHOD_LABELS[r.serviceMethod]}</div>
                    </div>
                    {r.priority !== 'NORMAL' && <Badge tone={PRIORITY_TONE[r.priority]}>{statusLabel(r.priority)}</Badge>}
                    <StatusBadge status={r.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Jobs by stage" />
          {totalOpen === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-slate-500">No open jobs.</p>
          ) : (
            <ul className="space-y-2 p-5">
              {data.jobsByStatus.sort((a, b) => b.count - a.count).map((j) => (
                <li key={j.status}>
                  <Link href={`/workshop/jobs?status=${j.status}`} className={cn('flex items-center justify-between rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50')}>
                    <span>{statusLabel(j.status)}</span><span className="font-semibold tabular-nums">{j.count}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
