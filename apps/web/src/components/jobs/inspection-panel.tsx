'use client';

import { useState } from 'react';
import { ClipboardCheck } from 'lucide-react';
import { api } from '@/lib/api';
import { cn, dateTime } from '@/lib/format';
import { useAction } from '@/lib/use-action';
import type { Inspection, JobDetail } from '@/lib/workshop-types';
import { PhotoUploader, type Uploaded } from '@/components/photo-uploader';
import { Alert, Badge, Button, Card, CardHeader, EmptyState, Field, Input, Textarea } from '@/components/ui';

type Draft = Record<string, { value: string; numericValue: string; comment: string }>;

const CHOICES: Record<string, string[]> = { PASS_FAIL: ['PASS', 'FAIL', 'NA'], NORMAL_ABNORMAL: ['NORMAL', 'ABNORMAL', 'NA'] };
const TONE: Record<string, string> = { PASS: 'bg-emerald-600 text-white', NORMAL: 'bg-emerald-600 text-white', FAIL: 'bg-red-600 text-white', ABNORMAL: 'bg-red-600 text-white', NA: 'bg-slate-500 text-white' };

function Editor({ inspection, onDone }: { inspection: Inspection; onDone: () => void }) {
  const [draft, setDraft] = useState<Draft>(() => Object.fromEntries(inspection.results.map((r) => [r.id, { value: r.value ?? '', numericValue: r.numericValue?.toString() ?? '', comment: r.comment }])));
  const [summary, setSummary] = useState(inspection.summary);
  const [remarks, setRemarks] = useState(inspection.remarks);
  const [photos, setPhotos] = useState<Uploaded[]>([]);
  const act = useAction();
  const body = () => ({
    summary, remarks, attachmentIds: photos.map((p) => p.id),
    results: inspection.results.map((r) => ({ id: r.id, value: r.responseType === 'NUMBER' ? undefined : draft[r.id]!.value || null, numericValue: r.responseType === 'NUMBER' ? (draft[r.id]!.numericValue === '' ? null : Number(draft[r.id]!.numericValue)) : undefined, comment: draft[r.id]!.comment })),
  });
  const sections = [...new Set(inspection.results.map((r) => r.section))];
  const set = (id: string, k: keyof Draft[string], v: string) => setDraft({ ...draft, [id]: { ...draft[id]!, [k]: v } });
  const save = async (complete: boolean) => {
    const r = await act.run(complete ? 'complete' : 'save', () => (complete ? api.post<Inspection>(`/inspections/${inspection.id}/complete`, body()) : api.put<Inspection>(`/inspections/${inspection.id}`, body())));
    if (r) { setPhotos([]); onDone(); }
  };
  return (
    <div className="space-y-5">
      {act.error && <Alert tone="error">{act.error}</Alert>}
      {sections.map((s) => (
        <Card key={s}>
          <CardHeader title={s} />
          <ul className="divide-y divide-slate-100">
            {inspection.results.filter((r) => r.section === s).map((r) => (
              <li key={r.id} className={cn('space-y-2 px-4 py-3', act.fieldErrors[`result.${r.id}`] && 'bg-red-50')}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-medium">{r.label}{r.templateItem?.required && <span className="ml-0.5 text-red-600">*</span>}</div>
                  {CHOICES[r.responseType] ? (
                    <div className="flex gap-1">
                      {CHOICES[r.responseType]!.map((c) => (
                        <button key={c} type="button" onClick={() => set(r.id, 'value', draft[r.id]!.value === c ? '' : c)}
                          className={cn('min-w-16 rounded-lg px-3 py-2 text-xs font-semibold ring-1 ring-slate-200', draft[r.id]!.value === c ? TONE[c] : 'bg-white text-slate-700')}>
                          {c === 'NA' ? 'N/A' : c.charAt(0) + c.slice(1).toLowerCase()}
                        </button>
                      ))}
                    </div>
                  ) : r.responseType === 'NUMBER' ? (
                    <div className="flex items-center gap-2"><Input type="number" inputMode="decimal" step="any" className="w-28" value={draft[r.id]!.numericValue} onChange={(e) => set(r.id, 'numericValue', e.target.value)} aria-label={r.label} />{r.unit && <span className="text-sm text-slate-500">{r.unit}</span>}</div>
                  ) : r.responseType === 'TEXT' ? (
                    <Input className="sm:w-72" value={draft[r.id]!.value} onChange={(e) => set(r.id, 'value', e.target.value)} aria-label={r.label} />
                  ) : <Badge>Add photos below</Badge>}
                </div>
                <Input placeholder="Comment (optional)" value={draft[r.id]!.comment} onChange={(e) => set(r.id, 'comment', e.target.value)} aria-label={`${r.label} comment`} className="text-xs" />
              </li>
            ))}
          </ul>
        </Card>
      ))}
      <Card className="space-y-4 p-5">
        <Field label="Inspection photos">{() => <PhotoUploader value={photos} onChange={setPhotos} context="INSPECTION" accept="image/*" />}</Field>
        <Field label="Summary of findings" required error={act.fieldErrors.summary} hint="The customer sees this summary">{(id) => <Textarea id={id} rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} />}</Field>
        <Field label="Internal remarks">{(id) => <Textarea id={id} rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} />}</Field>
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" loading={act.busy === 'save'} onClick={() => save(false)}>Save progress</Button>
          <Button loading={act.busy === 'complete'} onClick={() => save(true)}>Complete inspection</Button>
        </div>
      </Card>
    </div>
  );
}

export function InspectionPanel({ job, onChanged }: { job: JobDetail; onChanged: () => void }) {
  const act = useAction();
  const open = job.inspections.find((i) => !i.completedAt);
  const canStart = job.canWork && ['EQUIPMENT_RECEIVED', 'AWAITING_INSPECTION', 'INSPECTION_IN_PROGRESS', 'REPAIR_IN_PROGRESS'].includes(job.status);
  return (
    <div className="space-y-5">
      {act.error && <Alert tone="error">{act.error}</Alert>}
      {open && job.canWork ? <Editor key={open.id} inspection={open} onDone={onChanged} /> : null}
      {!open && canStart && (
        <Card className="flex flex-col items-start gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div><div className="font-semibold">{job.inspections.length ? 'Start another inspection' : 'Start the inspection'}</div><div className="text-sm text-slate-600">Uses the {job.equipment.category.name} checklist.</div></div>
          <Button loading={act.busy === 'start'} onClick={async () => { if (await act.run('start', () => api.post(`/jobs/${job.id}/inspections`, {}))) onChanged(); }}><ClipboardCheck className="size-4" /> Start inspection</Button>
        </Card>
      )}
      {job.inspections.filter((i) => i.completedAt || !job.canWork).map((i) => (
        <Card key={i.id}>
          <CardHeader title={`Inspection ${i.completedAt ? `completed ${dateTime(i.completedAt)}` : 'in progress'}`} description={i.technician?.displayName} />
          <div className="space-y-3 p-5">
            {i.summary && <p className="text-sm"><b>Summary:</b> {i.summary}</p>}
            {i.remarks && <p className="text-sm text-slate-600"><b>Remarks:</b> {i.remarks}</p>}
            <ul className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
              {i.results.map((r) => (
                <li key={r.id} className="flex justify-between gap-3 border-b border-slate-50 py-1">
                  <span className="text-slate-600">{r.label}</span>
                  <span className={cn('font-medium', ['FAIL', 'ABNORMAL'].includes(r.value ?? '') && 'text-red-600')}>{r.responseType === 'NUMBER' ? (r.numericValue ?? '—') + (r.unit ? ` ${r.unit}` : '') : r.value ?? '—'}{r.comment ? ` · ${r.comment}` : ''}</span>
                </li>
              ))}
            </ul>
            {!!i.attachments.length && (
              <div className="flex flex-wrap gap-2">{i.attachments.map((a) => (
                // eslint-disable-next-line @next/next/no-img-element
                <a key={a.id} href={`/api/v1/files/${a.id}`} target="_blank" rel="noreferrer"><img src={`/api/v1/files/${a.id}`} alt={a.fileName} className="size-20 rounded-lg object-cover" /></a>
              ))}</div>
            )}
          </div>
        </Card>
      ))}
      {!job.inspections.length && !canStart && <EmptyState title="No inspection yet" />}
    </div>
  );
}
