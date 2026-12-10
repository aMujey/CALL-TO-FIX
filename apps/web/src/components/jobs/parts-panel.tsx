'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Package, Undo2 } from 'lucide-react';
import { fromMinor, toMinor } from '@ctf/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { InventoryItem } from '@/lib/billing-types';
import { date, money } from '@/lib/format';
import { useAction } from '@/lib/use-action';
import type { JobDetail, Quotation } from '@/lib/workshop-types';
import { PartPicker } from '@/components/inventory/part-picker';
import { ReasonModal } from '@/components/billing/payment-modals';
import { Alert, Badge, Button, Card, CardHeader, Field, Input, Modal, Select } from '@/components/ui';

/** Parts used on a job. Stocked parts leave inventory when recorded and come back when returned. */
export function PartsPanel({ job, onChanged }: { job: JobDetail; onChanged: () => void }) {
  const { can } = useAuth();
  const canPrice = can('jobs.manage') || can('invoices.write');
  const editable = (job.canWork || can('jobs.manage')) && !['DELIVERED', 'CLOSED', 'CANCELLED'].includes(job.status) && !job.invoices.some((i) => i.status === 'ISSUED');
  const approved = job.quotations.find((q) => q.status === 'APPROVED');
  const { data: quote } = useQuery({ queryKey: ['quotation', approved?.id], queryFn: () => api.get<Quotation>(`/quotations/${approved!.id}`), enabled: !!approved });
  const quoteLines = (quote?.items ?? []).filter((i) => i.kind === 'PART' || i.kind === 'CONSUMABLE');
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const [returning, setReturning] = useState<string | null>(null);
  const [item, setItem] = useState<InventoryItem | null>(null);
  const [v, setV] = useState({ description: '', quantity: '1', unitPrice: '', chargeable: true, quotationItemId: '' });
  const act = useAction();
  const reset = () => { setItem(null); setV({ description: '', quantity: '1', unitPrice: '', chargeable: true, quotationItemId: '' }); act.clear(); };
  const save = async () => {
    const r = await act.run('issue', () => api.post(`/jobs/${job.id}/parts`, {
      inventoryItemId: item?.id ?? null, description: v.description, quantity: Number(v.quantity) || 0, chargeable: v.chargeable,
      quotationItemId: v.quotationItemId || null, ...(canPrice && v.unitPrice !== '' ? { unitPrice: toMinor(v.unitPrice) } : {}),
    }));
    if (r) { setOpen(false); reset(); onChanged(); }
  };
  const active = job.parts.filter((p) => !p.returnedAt);
  return (
    <Card>
      <CardHeader title="Parts used" description="Recording a stocked part takes it out of inventory." actions={editable ? <Button size="sm" onClick={() => { reset(); setOpen(true); }}><Package className="size-4" /> Record part</Button> : undefined} />
      {!job.parts.length ? <p className="px-5 py-8 text-center text-sm text-slate-500">No parts recorded yet.</p> : (
        <ul className="divide-y divide-slate-100">
          {job.parts.map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-5 py-3 text-sm">
              <div className="min-w-0 flex-1">
                <div className={p.returnedAt ? 'text-slate-400 line-through' : 'font-medium'}>{Number(p.quantity)} × {p.description}</div>
                <div className="text-xs text-slate-500">
                  {p.inventoryItem ? `Stock ${p.inventoryItem.sku}` : 'Not stocked'} · {date(p.createdAt)}
                  {p.quotationItemId && ' · on quotation'}{!p.chargeable && ' · no charge'}{p.returnedAt && ` · returned ${date(p.returnedAt)}`}
                </div>
              </div>
              {canPrice && <span className="tabular-nums text-slate-600">{money(p.unitPrice)}</span>}
              {!p.chargeable && <Badge>Free</Badge>}
              {editable && !p.returnedAt && <Button size="sm" variant="ghost" onClick={() => setReturning(p.id)}><Undo2 className="size-4" /> Return</Button>}
            </li>
          ))}
        </ul>
      )}
      {!!active.length && <p className="border-t border-slate-100 px-5 py-2.5 text-xs text-slate-500">Parts on the approved quotation are billed from the quotation; other chargeable parts are added to the invoice.</p>}

      <Modal open={open} onClose={() => setOpen(false)} title="Record part used" footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Back</Button><Button loading={act.busy === 'issue'} onClick={save}>Record</Button></>}>
        <div className="space-y-4">
          {act.error && <Alert tone="error">{act.error}</Alert>}
          {item ? (
            <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3 text-sm">
              <div><div className="font-medium">{item.description}</div><div className="text-xs text-slate-500">{item.sku} · {item.currentStock} {item.unit} in stock</div></div>
              <Button size="sm" variant="ghost" onClick={() => setItem(null)}>Change</Button>
            </div>
          ) : (
            <div className="space-y-3">
              <Button variant="secondary" className="w-full" onClick={() => setPicking(true)}><Package className="size-4" /> Choose from stock</Button>
              <Field label="Or describe a part that is not stocked" hint="e.g. bought in from a shop for this job" error={act.fieldErrors.description}>{(id) => <Input id={id} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />}</Field>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={`Quantity${item ? ` (${item.unit})` : ''}`} required error={act.fieldErrors.quantity}>{(id) => <Input id={id} type="number" min={0} step="0.001" inputMode="decimal" value={v.quantity} onChange={(e) => setV({ ...v, quantity: e.target.value })} />}</Field>
            {canPrice && <Field label="Price each (MVR)" hint={item ? `Default ${money(item.sellingPrice)}` : 'Required for non-stock parts'} error={act.fieldErrors.unitPrice}>{(id) => <Input id={id} type="number" min={0} step="0.01" value={v.unitPrice} onChange={(e) => setV({ ...v, unitPrice: e.target.value })} />}</Field>}
          </div>
          {!!quoteLines.length && (
            <Field label="Covered by quotation line" hint="Pick the line this part fulfils so it is not billed twice">{(id) => (
              <Select id={id} value={v.quotationItemId} onChange={(e) => setV({ ...v, quotationItemId: e.target.value })}>
                <option value="">Not on the quotation (extra)</option>
                {quoteLines.map((l) => <option key={l.id} value={l.id}>{Number(l.quantity)} × {l.description} · {money(l.unitPrice)}</option>)}
              </Select>
            )}</Field>
          )}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={v.chargeable} onChange={(e) => setV({ ...v, chargeable: e.target.checked })} /> Charge the customer for this part</label>
        </div>
      </Modal>
      <PartPicker open={picking} onClose={() => setPicking(false)} onPick={(it) => { setItem(it); if (canPrice) setV((x) => ({ ...x, unitPrice: String(fromMinor(it.sellingPrice)) })); }} />
      <ReasonModal open={!!returning} onClose={() => setReturning(null)} title="Return part to stock" confirm="Return part" label="Why is it being returned?"
        onSubmit={(reason) => api.post(`/job-parts/${returning}/return`, { reason }).then(onChanged)} />
    </Card>
  );
}
