'use client';

import { useEffect, useState } from 'react';
import { useAction } from '@/lib/use-action';
import { Alert, Button, Field, Input, Modal, Textarea } from '@/components/ui';

export interface ReceiveInput { receivingCondition: string; visibleDamage: string; accessoriesReceived: string; customerRemarks: string; meterReadingIn?: number | null; expectedCompletionAt?: string | null }

/** Section B of the job card: what was received and in what condition. */
export function ReceiveModal({ open, onClose, onSubmit, meterType, extra }: { open: boolean; onClose: () => void; onSubmit: (v: ReceiveInput) => Promise<unknown>; meterType: string | null; extra?: React.ReactNode }) {
  const [v, setV] = useState<ReceiveInput>({ receivingCondition: '', visibleDamage: '', accessoriesReceived: '', customerRemarks: '' });
  const [meter, setMeter] = useState('');
  const [due, setDue] = useState('');
  const { busy, error, fieldErrors, run, clear } = useAction();
  useEffect(() => { if (open) { clear(); setV({ receivingCondition: '', visibleDamage: '', accessoriesReceived: '', customerRemarks: '' }); setMeter(''); setDue(''); } /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [open]);
  const set = (k: keyof ReceiveInput) => (e: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>) => setV({ ...v, [k]: e.target.value });
  return (
    <Modal open={open} onClose={onClose} title="Receive equipment" size="lg" footer={
      <>
        <Button variant="ghost" onClick={onClose}>Close</Button>
        <Button loading={busy === 'save'} onClick={() => run('save', () => onSubmit({ ...v, meterReadingIn: meter ? Number(meter) : null, expectedCompletionAt: due ? new Date(`${due}T17:00:00+05:00`).toISOString() : null }))}>Create job card</Button>
      </>
    }>
      <div className="space-y-4">
        {error && <Alert tone="error">{error}</Alert>}
        {extra}
        <Field label="Condition when received" error={fieldErrors.receivingCondition}>{(id) => <Textarea id={id} rows={2} value={v.receivingCondition} onChange={set('receivingCondition')} placeholder="e.g. Powers on, dusty, no remote" />}</Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Visible damage">{(id) => <Textarea id={id} rows={2} value={v.visibleDamage} onChange={set('visibleDamage')} />}</Field>
          <Field label="Accessories received">{(id) => <Textarea id={id} rows={2} value={v.accessoriesReceived} onChange={set('accessoriesReceived')} placeholder="e.g. Helmet, key, charger" />}</Field>
        </div>
        <Field label="Customer remarks">{(id) => <Textarea id={id} rows={2} value={v.customerRemarks} onChange={set('customerRemarks')} />}</Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={meterType === 'HOURS' ? 'Running hours' : 'Mileage / meter reading'} hint="Leave blank if not applicable" error={fieldErrors.meterReadingIn}>{(id) => <Input id={id} type="number" min={0} inputMode="numeric" value={meter} onChange={(e) => setMeter(e.target.value)} />}</Field>
          <Field label="Expected completion date">{(id) => <Input id={id} type="date" value={due} onChange={(e) => setDue(e.target.value)} />}</Field>
        </div>
      </div>
    </Modal>
  );
}
