'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { time, todayInTz } from '@/lib/format';
import { addDaysStr } from '@/lib/dates';
import { useAction, zonedIso } from '@/lib/use-action';
import type { CalendarAppointment, TechnicianFull } from '@/lib/workshop-types';
import { Alert, Button, Field, Input, Modal, Select, Textarea } from '@/components/ui';

export interface ScheduleInput { startsAt: string; technicianId?: string; override: boolean; notes: string }

export function useTechnicians() {
  return useQuery({ queryKey: ['technicians'], queryFn: () => api.get<TechnicianFull[]>('/technicians'), staleTime: 60_000 });
}

/** Pick a date, time and technician; shows that technician's existing bookings for the day. */
export function ScheduleModal({ open, onClose, title, submitLabel, defaultTechnicianId, defaultDate, defaultTime, onSubmit }: {
  open: boolean;
  onClose: () => void;
  title: string;
  submitLabel: string;
  defaultTechnicianId?: string | null;
  defaultDate?: string | null;
  defaultTime?: string | null;
  onSubmit: (input: ScheduleInput) => Promise<unknown>;
}) {
  const { data: techs } = useTechnicians();
  const [date, setDate] = useState(defaultDate ?? addDaysStr(todayInTz(), 1));
  const [at, setAt] = useState(defaultTime ?? '09:00');
  const [technicianId, setTechnicianId] = useState(defaultTechnicianId ?? '');
  const [override, setOverride] = useState(false);
  const [notes, setNotes] = useState('');
  const { busy, error, fieldErrors, run, clear } = useAction();

  useEffect(() => {
    if (open) {
      clear();
      setDate(defaultDate ?? addDaysStr(todayInTz(), 1));
      setAt(defaultTime ?? '09:00');
      setTechnicianId(defaultTechnicianId ?? '');
      setOverride(false);
      setNotes('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const { data: busyList } = useQuery({
    queryKey: ['tech-day', technicianId, date],
    enabled: open && !!technicianId && !!date,
    queryFn: () => api.get<CalendarAppointment[]>('/appointments', { from: zonedIso(date, '00:00'), to: zonedIso(addDaysStr(date, 1), '00:00'), technicianId }),
  });
  const active = (techs ?? []).filter((t) => t.isActive);

  return (
    <Modal open={open} onClose={onClose} title={title} footer={
      <>
        <Button variant="ghost" onClick={onClose}>Close</Button>
        <Button loading={busy === 'save'} onClick={async () => { const r = await run('save', () => onSubmit({ startsAt: zonedIso(date, at), technicianId: technicianId || undefined, override, notes })); if (r !== undefined) onClose(); }}>{submitLabel}</Button>
      </>
    }>
      <div className="space-y-4">
        {error && <Alert tone="error">{error}</Alert>}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date" required error={fieldErrors.startsAt}>{(id) => <Input id={id} type="date" value={date} min={todayInTz()} onChange={(e) => setDate(e.target.value)} />}</Field>
          <Field label="Start time" required>{(id) => <Input id={id} type="time" step={900} value={at} onChange={(e) => setAt(e.target.value)} />}</Field>
        </div>
        <Field label="Technician" hint="Leave empty to pick any qualified technician who is free" error={fieldErrors.technicianId}>
          {(id) => (
            <Select id={id} value={technicianId} onChange={(e) => setTechnicianId(e.target.value)}>
              <option value="">Any available technician</option>
              {active.map((t) => <option key={t.id} value={t.id}>{t.displayName} · {t.skills.map((s) => s.skill.name).join(', ') || 'no skills'}</option>)}
            </Select>
          )}
        </Field>
        {technicianId && (
          <div className="rounded-lg bg-slate-50 p-3 text-sm">
            <div className="mb-1 font-medium text-slate-700">Already booked that day</div>
            {!busyList?.length ? <div className="text-slate-500">Nothing booked.</div> : (
              <ul className="space-y-0.5 text-slate-600">
                {busyList.map((a) => <li key={a.id}>{time(a.startsAt)}–{time(a.endsAt)} · {a.customer.name} ({a.serviceRequest.service.name})</li>)}
              </ul>
            )}
          </div>
        )}
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-0.5" checked={override} onChange={(e) => setOverride(e.target.checked)} />
          <span>Allow a time outside normal hours or slots. Double booking is still prevented.</span>
        </label>
        <Field label="Note for the customer (optional)">{(id) => <Textarea id={id} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />}</Field>
      </div>
    </Modal>
  );
}
