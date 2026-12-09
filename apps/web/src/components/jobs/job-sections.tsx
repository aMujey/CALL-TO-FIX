'use client';

import { useState } from 'react';
import { Pencil } from 'lucide-react';
import { api } from '@/lib/api';
import { useAction } from '@/lib/use-action';
import { date, statusLabel } from '@/lib/format';
import type { JobDetail } from '@/lib/workshop-types';
import { Alert, Button, Card, CardHeader, Field, Input, Select, Textarea } from '@/components/ui';

type FieldDef = { key: keyof JobDetail; label: string; type?: 'text' | 'number' | 'date' | 'priority' };
export const SECTION_DEFS: { key: 'general' | 'receiving' | 'diagnosis' | 'execution' | 'testing'; title: string; manager?: boolean; fields: FieldDef[] }[] = [
  { key: 'general', title: 'A. General', manager: true, fields: [{ key: 'priority', label: 'Priority', type: 'priority' }, { key: 'expectedCompletionAt', label: 'Expected completion', type: 'date' }, { key: 'serviceLocation', label: 'Service location' }] },
  { key: 'receiving', title: 'B. Equipment receiving', manager: true, fields: [
    { key: 'customerComplaint', label: 'Customer complaint' }, { key: 'receivingCondition', label: 'Condition when received' }, { key: 'visibleDamage', label: 'Visible damage' },
    { key: 'accessoriesReceived', label: 'Accessories received' }, { key: 'customerRemarks', label: 'Customer remarks' }, { key: 'meterReadingIn', label: 'Meter reading in', type: 'number' },
  ] },
  { key: 'diagnosis', title: 'C. Diagnosis', fields: [
    { key: 'identifiedFaults', label: 'Identified faults' }, { key: 'probableCause', label: 'Probable cause' }, { key: 'recommendedRepair', label: 'Recommended repair' },
    { key: 'requiredParts', label: 'Required parts' }, { key: 'estimatedLabourMinutes', label: 'Estimated labour (minutes)', type: 'number' },
  ] },
  { key: 'execution', title: 'D. Work execution', fields: [{ key: 'workPerformed', label: 'Work performed' }, { key: 'technicianRemarks', label: 'Technician remarks (internal)' }] },
  { key: 'testing', title: 'E. Testing and completion', fields: [{ key: 'testingProcedure', label: 'Testing procedure' }, { key: 'testResults', label: 'Test results' }, { key: 'completionRemarks', label: 'Completion remarks' }] },
];

function display(job: JobDetail, f: FieldDef) {
  const v = job[f.key] as unknown;
  if (v === null || v === undefined || v === '') return <span className="text-slate-400">—</span>;
  if (f.type === 'date') return date(String(v));
  if (f.type === 'priority') return statusLabel(String(v));
  return <span className="whitespace-pre-line">{String(v)}</span>;
}

export function JobSection({ job, def, canEdit, onSaved }: { job: JobDetail; def: (typeof SECTION_DEFS)[number]; canEdit: boolean; onSaved: (j: JobDetail) => void }) {
  const [editing, setEditing] = useState(false);
  const [vals, setVals] = useState<Record<string, string>>({});
  const act = useAction();
  const start = () => {
    setVals(Object.fromEntries(def.fields.map((f) => {
      const v = job[f.key] as unknown;
      return [f.key, v == null ? '' : f.type === 'date' ? String(v).slice(0, 10) : String(v)];
    })));
    act.clear();
    setEditing(true);
  };
  const save = async () => {
    const body: Record<string, unknown> = {};
    for (const f of def.fields) {
      const v = vals[f.key as string] ?? '';
      body[f.key as string] = f.type === 'number' ? (v === '' ? null : Number(v)) : f.type === 'date' ? (v ? new Date(`${v}T17:00:00+05:00`).toISOString() : null) : v;
    }
    const r = await act.run('save', () => api.patch<JobDetail>(`/jobs/${job.id}/sections/${def.key}`, body));
    if (r) { onSaved(r); setEditing(false); }
  };
  const visible = def.fields.filter((f) => f.key in job);
  return (
    <Card>
      <CardHeader title={def.title} actions={canEdit && !editing ? <Button size="sm" variant="ghost" onClick={start}><Pencil className="size-3.5" /> Edit</Button> : undefined} />
      <div className="p-5">
        {editing ? (
          <div className="space-y-4">
            {act.error && <Alert tone="error">{act.error}</Alert>}
            {visible.map((f) => (
              <Field key={f.key as string} label={f.label} error={act.fieldErrors[f.key as string]}>
                {(id) => f.type === 'priority' ? (
                  <Select id={id} value={vals[f.key as string]} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })}>{['LOW', 'NORMAL', 'HIGH', 'EMERGENCY'].map((p) => <option key={p} value={p}>{statusLabel(p)}</option>)}</Select>
                ) : f.type === 'number' || f.type === 'date' ? (
                  <Input id={id} type={f.type} min={0} value={vals[f.key as string]} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })} />
                ) : (
                  <Textarea id={id} rows={2} value={vals[f.key as string]} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })} />
                )}
              </Field>
            ))}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
              <Button loading={act.busy === 'save'} onClick={save}>Save</Button>
            </div>
          </div>
        ) : (
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {visible.map((f) => (
              <div key={f.key as string}>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{f.label}</dt>
                <dd className="mt-0.5 text-sm text-slate-800">{display(job, f)}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </Card>
  );
}
