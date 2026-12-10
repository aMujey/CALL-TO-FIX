'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BellRing, Plus } from 'lucide-react';
import { api, type Page } from '@/lib/api';
import { date, statusLabel } from '@/lib/format';
import { useAction } from '@/lib/use-action';
import { Alert, Badge, Button, Card, DataTable, EmptyState, ErrorState, Field, Input, Modal, PageHeader, Pagination, Select, Spinner, StatusBadge, Tabs } from '@/components/ui';

interface Schedule {
  id: string; status: string; intervalType: string; intervalValue: number; reminderLeadDays: number; lastServiceOn: string | null; lastMeter: number | null;
  nextDueOn: string | null; nextDueMeter: number | null; lastRemindedAt: string | null; isOverdue: boolean; meterUnit: string | null; equipmentName: string;
  plan: { id: string; name: string } | null; service: { id: string; name: string } | null;
  equipment: { id: string; code: string; serialNumber: string | null; meterReading: number | null; customer: { id: string; name: string; mobile: string } };
}
interface Plan { id: string; name: string; serviceId: string; equipmentCategoryId: string | null; intervalType: string; intervalValue: number; reminderLeadDays: number; autoApply: boolean; isActive: boolean; service: { id: string; name: string }; equipmentCategory: { id: string; name: string } | null; _count: { schedules: number } }
interface CatalogueCat { id: string; name: string; equipmentCategoryId: string | null; services: { id: string; name: string }[] }
type TabKey = 'due' | 'overdue' | 'ACTIVE' | 'PAUSED' | 'plans';
const INTERVAL: Record<string, string> = { DAYS: 'days', MONTHS: 'months', MILEAGE_KM: 'km', RUNNING_HOURS: 'running hours' };

function ScheduleModal({ s, onClose }: { s: Schedule; onClose: () => void }) {
  const qc = useQueryClient();
  const meter = s.intervalType === 'MILEAGE_KM' || s.intervalType === 'RUNNING_HOURS';
  const [v, setV] = useState({ status: s.status, nextDueOn: s.nextDueOn?.slice(0, 10) ?? '', nextDueMeter: s.nextDueMeter != null ? String(s.nextDueMeter) : '', intervalValue: String(s.intervalValue), reminderLeadDays: String(s.reminderLeadDays) });
  const act = useAction();
  const save = async () => {
    const r = await act.run('save', () => api.patch(`/maintenance/schedules/${s.id}`, {
      status: v.status, intervalValue: Number(v.intervalValue) || undefined, reminderLeadDays: Number(v.reminderLeadDays),
      ...(meter ? { nextDueMeter: v.nextDueMeter === '' ? null : Number(v.nextDueMeter) } : { nextDueOn: v.nextDueOn || null }),
    }));
    if (r) { qc.invalidateQueries({ queryKey: ['maintenance'] }); onClose(); }
  };
  return (
    <Modal open onClose={onClose} size="sm" title={`${s.service?.name ?? 'Maintenance'} · ${s.equipmentName}`} footer={<><Button variant="ghost" onClick={onClose}>Back</Button><Button loading={act.busy === 'save'} onClick={save}>Save</Button></>}>
      <div className="space-y-4">
        {act.error && <Alert tone="error">{act.error}</Alert>}
        <p className="text-sm text-slate-600">{s.equipment.customer.name} · {s.equipment.customer.mobile}. Last serviced {s.lastServiceOn ? date(s.lastServiceOn) : 'not yet recorded'}.</p>
        {meter
          ? <Field label={`Next due at (${s.meterUnit})`} hint={s.equipment.meterReading != null ? `Current reading ${s.equipment.meterReading.toLocaleString()}` : undefined}>{(id) => <Input id={id} type="number" min={0} value={v.nextDueMeter} onChange={(e) => setV({ ...v, nextDueMeter: e.target.value })} />}</Field>
          : <Field label="Next due on">{(id) => <Input id={id} type="date" value={v.nextDueOn} onChange={(e) => setV({ ...v, nextDueOn: e.target.value })} />}</Field>}
        <div className="grid grid-cols-2 gap-3">
          <Field label={`Every (${INTERVAL[s.intervalType]})`}>{(id) => <Input id={id} type="number" min={1} value={v.intervalValue} onChange={(e) => setV({ ...v, intervalValue: e.target.value })} />}</Field>
          <Field label="Remind days before">{(id) => <Input id={id} type="number" min={0} max={90} value={v.reminderLeadDays} onChange={(e) => setV({ ...v, reminderLeadDays: e.target.value })} />}</Field>
        </div>
        <Field label="Status">{(id) => <Select id={id} value={v.status} onChange={(e) => setV({ ...v, status: e.target.value })}><option value="ACTIVE">Active</option><option value="PAUSED">Paused</option><option value="ENDED">Ended</option></Select>}</Field>
      </div>
    </Modal>
  );
}

function PlanModal({ plan, onClose }: { plan?: Plan; onClose: () => void }) {
  const qc = useQueryClient();
  const { data: cats } = useQuery({ queryKey: ['catalogue'], queryFn: () => api.get<CatalogueCat[]>('/public/catalogue'), staleTime: 300_000 });
  const [v, setV] = useState({ name: plan?.name ?? '', serviceId: plan?.serviceId ?? '', intervalType: plan?.intervalType ?? 'MONTHS', intervalValue: String(plan?.intervalValue ?? 3), reminderLeadDays: String(plan?.reminderLeadDays ?? 7), autoApply: plan?.autoApply ?? true, isActive: plan?.isActive ?? true });
  const act = useAction();
  const save = async () => {
    const cat = cats?.find((c) => c.services.some((s) => s.id === v.serviceId));
    const body = { ...v, intervalValue: Number(v.intervalValue) || 0, reminderLeadDays: Number(v.reminderLeadDays) || 0, equipmentCategoryId: cat?.equipmentCategoryId ?? null };
    const r = await act.run('save', () => (plan ? api.patch(`/maintenance/plans/${plan.id}`, body) : api.post('/maintenance/plans', body)));
    if (r) { qc.invalidateQueries({ queryKey: ['maintenance-plans'] }); onClose(); }
  };
  return (
    <Modal open onClose={onClose} title={plan ? 'Edit maintenance plan' : 'New maintenance plan'} footer={<><Button variant="ghost" onClick={onClose}>Close</Button><Button loading={act.busy === 'save'} onClick={save}>Save</Button></>}>
      <div className="space-y-4">
        {act.error && <Alert tone="error">{act.error}</Alert>}
        <Field label="Plan name" required error={act.fieldErrors.name}>{(id) => <Input id={id} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} placeholder="AC servicing every 3 months" />}</Field>
        <Field label="Service" required error={act.fieldErrors.serviceId} hint="Delivering a job for this service starts or resets the schedule">{(id) => (
          <Select id={id} value={v.serviceId} onChange={(e) => setV({ ...v, serviceId: e.target.value })}>
            <option value="">Choose…</option>
            {(cats ?? []).map((c) => <optgroup key={c.id} label={c.name}>{c.services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</optgroup>)}
          </Select>
        )}</Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Every" error={act.fieldErrors.intervalValue}>{(id) => <Input id={id} type="number" min={1} value={v.intervalValue} onChange={(e) => setV({ ...v, intervalValue: e.target.value })} />}</Field>
          <Field label="Unit">{(id) => <Select id={id} value={v.intervalType} onChange={(e) => setV({ ...v, intervalType: e.target.value })}>{Object.entries(INTERVAL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>}</Field>
          <Field label="Remind days before">{(id) => <Input id={id} type="number" min={0} max={90} value={v.reminderLeadDays} onChange={(e) => setV({ ...v, reminderLeadDays: e.target.value })} />}</Field>
        </div>
        <div className="flex flex-wrap gap-6 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={v.autoApply} onChange={(e) => setV({ ...v, autoApply: e.target.checked })} /> Apply automatically to equipment in this category</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={v.isActive} onChange={(e) => setV({ ...v, isActive: e.target.checked })} /> Active</label>
        </div>
      </div>
    </Modal>
  );
}

export default function MaintenancePage() {
  const [tab, setTab] = useState<TabKey>('due');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Schedule | null>(null);
  const [plan, setPlan] = useState<Plan | 'new' | null>(null);
  const act = useAction();
  const [ran, setRan] = useState<string | null>(null);
  const schedules = useQuery({
    queryKey: ['maintenance', tab, q, page],
    queryFn: () => api.get<Page<Schedule>>('/maintenance/schedules', { dueWithinDays: tab === 'due' ? 30 : undefined, overdue: tab === 'overdue' ? 'true' : undefined, status: tab === 'ACTIVE' || tab === 'PAUSED' ? tab : undefined, q: q || undefined, page }),
    enabled: tab !== 'plans',
  });
  const plans = useQuery({ queryKey: ['maintenance-plans'], queryFn: () => api.get<Plan[]>('/maintenance/plans'), enabled: tab === 'plans' });
  const run = async () => {
    const r = await act.run('run', () => api.post<{ maintenanceReminders: number; warrantyReminders: number; expiredWarranties: number }>('/maintenance/run-reminders'));
    if (r) { setRan(`Sent ${r.maintenanceReminders} maintenance and ${r.warrantyReminders} warranty reminders.`); schedules.refetch(); }
  };
  return (
    <>
      <PageHeader title="Preventive maintenance" description="Schedules start when a job is delivered. Customers get reminders automatically each morning."
        actions={<div className="flex gap-2">
          <Button variant="secondary" loading={act.busy === 'run'} onClick={run}><BellRing className="size-4" /> Send due reminders now</Button>
          {tab === 'plans' && <Button onClick={() => setPlan('new')}><Plus className="size-4" /> New plan</Button>}
        </div>} />
      {act.error && <Alert tone="error" className="mb-4">{act.error}</Alert>}
      {ran && <Alert tone="success" className="mb-4">{ran}</Alert>}
      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <Tabs value={tab} onChange={(v) => { setTab(v); setPage(1); }} tabs={[{ value: 'due', label: 'Due in 30 days' }, { value: 'overdue', label: 'Overdue' }, { value: 'ACTIVE', label: 'All active' }, { value: 'PAUSED', label: 'Paused' }, { value: 'plans', label: 'Plans' }]} />
          {tab !== 'plans' && <Input className="lg:w-64" placeholder="Customer, serial or equipment code" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Search schedules" />}
        </div>
        {tab === 'plans' ? (
          plans.isLoading ? <Spinner /> : plans.error || !plans.data ? <ErrorState error={plans.error} retry={plans.refetch} /> : !plans.data.length ? <EmptyState title="No maintenance plans" /> : (
            <DataTable rows={plans.data} onRowClick={(p) => setPlan(p)} columns={[
              { key: 'n', header: 'Plan', cell: (p) => <span className="font-medium">{p.name}</span> },
              { key: 's', header: 'Service', cell: (p) => p.service.name },
              { key: 'c', header: 'Equipment', hideSm: true, cell: (p) => p.equipmentCategory?.name ?? 'Any' },
              { key: 'i', header: 'Interval', cell: (p) => `Every ${p.intervalValue} ${INTERVAL[p.intervalType]}` },
              { key: 'u', header: 'Schedules', hideSm: true, cell: (p) => p._count.schedules },
              { key: 'a', header: '', cell: (p) => <div className="flex gap-1">{!p.isActive && <Badge>Inactive</Badge>}{p.autoApply && <Badge tone="brand">Auto</Badge>}</div> },
            ]} />
          )
        ) : schedules.isLoading ? <Spinner /> : schedules.error || !schedules.data ? <ErrorState error={schedules.error} retry={schedules.refetch} /> : !schedules.data.items.length ? <EmptyState title="Nothing here" description={tab === 'due' ? 'No maintenance is due in the next 30 days.' : undefined} /> : (
          <>
            <DataTable rows={schedules.data.items} onRowClick={(s) => setEditing(s)} columns={[
              { key: 'c', header: 'Customer', cell: (s) => <div><Link href={`/workshop/customers/${s.equipment.customer.id}`} className="font-medium text-brand-700" onClick={(e) => e.stopPropagation()}>{s.equipment.customer.name}</Link><div className="text-xs text-slate-500">{s.equipment.customer.mobile}</div></div> },
              { key: 'e', header: 'Equipment', cell: (s) => <Link href={`/workshop/equipment/${s.equipment.id}`} className="hover:underline" onClick={(e) => e.stopPropagation()}>{s.equipmentName}</Link> },
              { key: 's', header: 'Service', hideSm: true, cell: (s) => <div>{s.service?.name}<div className="text-xs text-slate-500">every {s.intervalValue} {INTERVAL[s.intervalType]}</div></div> },
              { key: 'l', header: 'Last done', hideSm: true, cell: (s) => (s.lastServiceOn ? date(s.lastServiceOn) : '—') },
              { key: 'n', header: 'Next due', cell: (s) => <span className={s.isOverdue ? 'font-semibold text-red-700' : ''}>{s.nextDueOn ? date(s.nextDueOn) : s.nextDueMeter != null ? `${s.nextDueMeter.toLocaleString()} ${s.meterUnit}` : 'Not set'}</span> },
              { key: 'st', header: 'Status', cell: (s) => <div className="flex flex-col items-start gap-0.5"><StatusBadge status={s.status} />{s.lastRemindedAt && <span className="text-[11px] text-slate-500">reminded {date(s.lastRemindedAt)}</span>}</div> },
            ]} />
            <Pagination page={schedules.data.page} pages={schedules.data.pages} total={schedules.data.total} onPage={setPage} />
          </>
        )}
      </Card>
      {editing && <ScheduleModal s={editing} onClose={() => setEditing(null)} />}
      {plan && <PlanModal plan={plan === 'new' ? undefined : plan} onClose={() => setPlan(null)} />}
      <p className="mt-3 text-xs text-slate-500">{statusLabel('ACTIVE')} schedules with a date or meter reading coming due are reminded once per due date.</p>
    </>
  );
}
