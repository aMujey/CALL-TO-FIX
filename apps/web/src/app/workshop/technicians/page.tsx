'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarOff, Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { dateTime } from '@/lib/format';
import { useAction, zonedIso } from '@/lib/use-action';
import type { TechnicianFull } from '@/lib/workshop-types';
import { useTechnicians } from '@/components/workshop/schedule-modal';
import { Alert, Badge, Button, Card, EmptyState, ErrorState, Field, Input, Modal, PageHeader, Spinner } from '@/components/ui';

interface Skill { id: string; name: string }

function TechForm({ tech, skills, onClose, onDone }: { tech?: TechnicianFull; skills: Skill[]; onClose: () => void; onDone: (temp?: string) => void }) {
  const [v, setV] = useState({
    name: tech?.displayName ?? '', email: '', mobile: tech?.phone ?? '', skillIds: tech?.skills.map((s) => s.skill.id) ?? [],
    maxJobsPerDay: String(tech?.maxJobsPerDay ?? 8), doesOnSite: tech?.doesOnSite ?? true, color: tech?.color ?? '#2563eb', isActive: tech?.isActive ?? true,
  });
  const act = useAction();
  const save = async () => {
    const r = await act.run('save', () => tech
      ? api.patch(`/technicians/${tech.id}`, { displayName: v.name, phone: v.mobile, skillIds: v.skillIds, maxJobsPerDay: Number(v.maxJobsPerDay), doesOnSite: v.doesOnSite, color: v.color, isActive: v.isActive })
      : api.post<{ temporaryPassword?: string }>('/technicians', { name: v.name, email: v.email, mobile: v.mobile, skillIds: v.skillIds, maxJobsPerDay: Number(v.maxJobsPerDay), doesOnSite: v.doesOnSite, color: v.color }));
    if (r) onDone((r as { temporaryPassword?: string }).temporaryPassword);
  };
  const toggle = (id: string) => setV({ ...v, skillIds: v.skillIds.includes(id) ? v.skillIds.filter((x) => x !== id) : [...v.skillIds, id] });
  return (
    <Modal open onClose={onClose} title={tech ? `Edit ${tech.displayName}` : 'Add technician'} footer={<><Button variant="ghost" onClick={onClose}>Close</Button><Button loading={act.busy === 'save'} onClick={save}>Save</Button></>}>
      <div className="space-y-4">
        {act.error && <Alert tone="error">{act.error}</Alert>}
        <Field label="Name" required error={act.fieldErrors.name ?? act.fieldErrors.displayName}>{(id) => <Input id={id} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />}</Field>
        {!tech && <Field label="Login email" required error={act.fieldErrors.email} hint="A temporary password is shown after saving">{(id) => <Input id={id} type="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} />}</Field>}
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Mobile" error={act.fieldErrors.mobile ?? act.fieldErrors.phone}>{(id) => <Input id={id} inputMode="tel" value={v.mobile} onChange={(e) => setV({ ...v, mobile: e.target.value })} />}</Field>
          <Field label="Max jobs per day">{(id) => <Input id={id} type="number" min={1} max={50} value={v.maxJobsPerDay} onChange={(e) => setV({ ...v, maxJobsPerDay: e.target.value })} />}</Field>
          <Field label="Calendar colour">{(id) => <Input id={id} type="color" className="h-10 p-1" value={v.color} onChange={(e) => setV({ ...v, color: e.target.value })} />}</Field>
        </div>
        <div>
          <div className="mb-1.5 text-sm font-medium text-slate-700">Skills</div>
          <div className="flex flex-wrap gap-2">
            {skills.map((s) => <button key={s.id} type="button" onClick={() => toggle(s.id)} className={`rounded-full px-3 py-1.5 text-sm ring-1 ${v.skillIds.includes(s.id) ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white text-slate-700 ring-slate-200'}`}>{s.name}</button>)}
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={v.doesOnSite} onChange={(e) => setV({ ...v, doesOnSite: e.target.checked })} /> Does on-site visits</label>
        {tech && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={v.isActive} onChange={(e) => setV({ ...v, isActive: e.target.checked })} /> Active (can be booked)</label>}
      </div>
    </Modal>
  );
}

function TimeOff({ tech, onClose, onDone }: { tech: TechnicianFull; onClose: () => void; onDone: () => void }) {
  const [v, setV] = useState({ from: '', fromTime: '08:00', to: '', toTime: '17:00', reason: 'Leave' });
  const act = useAction();
  return (
    <Modal open onClose={onClose} title={`Time off for ${tech.displayName}`} footer={<><Button variant="ghost" onClick={onClose}>Close</Button><Button loading={act.busy === 'save'} disabled={!v.from || !v.to} onClick={async () => { if (await act.run('save', () => api.post(`/technicians/${tech.id}/time-off`, { startsAt: zonedIso(v.from, v.fromTime), endsAt: zonedIso(v.to, v.toTime), reason: v.reason }))) onDone(); }}>Add</Button></>}>
      <div className="space-y-4">
        {act.error && <Alert tone="error">{act.error}</Alert>}
        <div className="grid grid-cols-2 gap-3">
          <Field label="From" required>{(id) => <Input id={id} type="date" value={v.from} onChange={(e) => setV({ ...v, from: e.target.value, to: v.to || e.target.value })} />}</Field>
          <Field label="Time">{(id) => <Input id={id} type="time" value={v.fromTime} onChange={(e) => setV({ ...v, fromTime: e.target.value })} />}</Field>
          <Field label="Until" required error={act.fieldErrors.endsAt}>{(id) => <Input id={id} type="date" value={v.to} onChange={(e) => setV({ ...v, to: e.target.value })} />}</Field>
          <Field label="Time">{(id) => <Input id={id} type="time" value={v.toTime} onChange={(e) => setV({ ...v, toTime: e.target.value })} />}</Field>
        </div>
        <Field label="Reason">{(id) => <Input id={id} value={v.reason} onChange={(e) => setV({ ...v, reason: e.target.value })} />}</Field>
        <p className="text-xs text-slate-500">No new bookings will be offered for this technician during this time.</p>
      </div>
    </Modal>
  );
}

export default function TechniciansPage() {
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useTechnicians();
  const { data: skills } = useQuery({ queryKey: ['skills'], queryFn: () => api.get<Skill[]>('/skills') });
  const [edit, setEdit] = useState<TechnicianFull | 'new' | null>(null);
  const [off, setOff] = useState<TechnicianFull | null>(null);
  const [temp, setTemp] = useState<string | null>(null);
  const act = useAction();
  const done = (t?: string) => { setEdit(null); setOff(null); qc.invalidateQueries({ queryKey: ['technicians'] }); if (t) setTemp(t); };
  if (isLoading) return <Spinner />;
  if (error || !data) return <ErrorState error={error} retry={refetch} />;
  return (
    <>
      <PageHeader title="Technicians" description="Skills decide which services each technician can be booked for" actions={<Button onClick={() => setEdit('new')}><Plus className="size-4" /> Add technician</Button>} />
      {temp && <Alert tone="success" className="mb-4" title="Technician account created">Temporary password: <code className="rounded bg-white px-1.5 py-0.5 font-mono">{temp}</code>. Share it privately; they should change it after first login.</Alert>}
      {act.error && <Alert tone="error" className="mb-4">{act.error}</Alert>}
      {!data.length ? <EmptyState title="No technicians yet" description="Add technicians so customers can book instant appointments." /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.map((t) => (
            <Card key={t.id} className={`p-5 ${t.isActive ? '' : 'opacity-60'}`}>
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-full text-sm font-bold text-white" style={{ background: t.color }}>{t.displayName.slice(0, 1)}</span>
                  <div><div className="font-semibold">{t.displayName}</div><div className="text-xs text-slate-500">{t.code} · {t.user.email}</div></div>
                </div>
                <Button size="sm" variant="ghost" onClick={() => setEdit(t)} aria-label={`Edit ${t.displayName}`}><Pencil className="size-4" /></Button>
              </div>
              <div className="mt-3 flex flex-wrap gap-1">{t.skills.length ? t.skills.map((s) => <Badge key={s.skill.id} tone="brand">{s.skill.name}</Badge>) : <Badge tone="red">No skills</Badge>}</div>
              <div className="mt-3 text-sm text-slate-600">{t._count.assignments} open jobs · up to {t.maxJobsPerDay}/day{t.doesOnSite ? ' · on-site' : ''}{!t.isActive && ' · inactive'}</div>
              <div className="mt-4 border-t border-slate-100 pt-3">
                <div className="mb-1 flex items-center justify-between text-xs font-semibold uppercase text-slate-500">Time off <button className="text-brand-700" onClick={() => setOff(t)}><CalendarOff className="mr-1 inline size-3.5" />Add</button></div>
                {!t.availability.length ? <div className="text-xs text-slate-400">None scheduled</div> : t.availability.map((a) => (
                  <div key={a.id} className="flex items-center justify-between text-xs"><span>{dateTime(a.startsAt)} – {dateTime(a.endsAt)} · {a.reason}</span>
                    <button aria-label="Remove time off" className="p-1 text-slate-400 hover:text-red-600" onClick={() => act.run('rm', () => api.del(`/technicians/${t.id}/time-off/${a.id}`)).then(() => refetch())}><Trash2 className="size-3.5" /></button></div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}
      {edit && <TechForm tech={edit === 'new' ? undefined : edit} skills={skills ?? []} onClose={() => setEdit(null)} onDone={done} />}
      {off && <TimeOff tech={off} onClose={() => setOff(null)} onDone={() => done()} />}
    </>
  );
}
