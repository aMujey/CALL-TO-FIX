'use client';

import { useState } from 'react';
import { Package, Plus, Trash2 } from 'lucide-react';
import { fromMinor, lineGross, toMinor } from '@ctf/shared';
import { money, statusLabel } from '@/lib/format';
import type { QuotationItem } from '@/lib/workshop-types';
import { PartPicker } from '@/components/inventory/part-picker';
import { Button, Input, Select } from '@/components/ui';

export type EditLine = { kind: QuotationItem['kind']; inventoryItemId: string | null; description: string; quantity: string; unitPrice: string; discount: string; taxable: boolean };
export const blankLine = (kind: EditLine['kind'] = 'LABOUR'): EditLine => ({ kind, inventoryItemId: null, description: '', quantity: '1', unitPrice: '', discount: '', taxable: true });
export const toEditLines = (items: QuotationItem[]): EditLine[] => items.map((i) => ({
  kind: i.kind, inventoryItemId: i.inventoryItemId ?? null, description: i.description, quantity: String(Number(i.quantity)),
  unitPrice: String(fromMinor(i.unitPrice)), discount: i.discount ? String(fromMinor(i.discount)) : '', taxable: i.taxable,
}));
/** Lines as the API expects them (money in laari). Empty rows are dropped. */
export const toApiLines = (lines: EditLine[]) => lines.filter((l) => l.description.trim() || l.unitPrice).map((l) => ({
  kind: l.kind, inventoryItemId: l.inventoryItemId, description: l.description.trim(), quantity: Number(l.quantity) || 0,
  unitPrice: toMinor(l.unitPrice || 0), discount: toMinor(l.discount || 0), taxable: l.taxable,
}));

/** Shared line editor for quotations and invoices. Parts can be picked from stock. */
export function LinesEditor({ lines, onChange, currency, fieldErrors = {} }: { lines: EditLine[]; onChange: (l: EditLine[]) => void; currency: string; fieldErrors?: Record<string, string> }) {
  const [picking, setPicking] = useState(false);
  const setLine = (i: number, patch: Partial<EditLine>) => onChange(lines.map((l, n) => (n === i ? { ...l, ...patch } : l)));
  return (
    <>
      <div className="divide-y divide-slate-100">
        {lines.map((l, i) => (
          <div key={i} className="grid grid-cols-12 gap-2 px-4 py-3">
            <Select aria-label="Type" className="col-span-6 sm:col-span-2" value={l.kind} onChange={(e) => setLine(i, { kind: e.target.value as EditLine['kind'] })}>
              <option value="LABOUR">Labour</option><option value="PART">Part</option><option value="CONSUMABLE">Consumable</option><option value="TRANSPORT">Transport</option><option value="OTHER">Other</option>
            </Select>
            <div className="order-first col-span-12 sm:order-none sm:col-span-4">
              <Input aria-label="Description" placeholder="Description" value={l.description} onChange={(e) => setLine(i, { description: e.target.value })} />
              {l.inventoryItemId && <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-brand-700"><Package className="size-3" /> from stock <button type="button" className="text-slate-400 underline" onClick={() => setLine(i, { inventoryItemId: null })}>unlink</button></span>}
            </div>
            <Input aria-label="Quantity" type="number" min={0} step="0.001" inputMode="decimal" className="col-span-3 sm:col-span-1" value={l.quantity} onChange={(e) => setLine(i, { quantity: e.target.value })} />
            <Input aria-label="Unit price" type="number" min={0} step="0.01" inputMode="decimal" placeholder="Price" className="col-span-3 sm:col-span-2" value={l.unitPrice} onChange={(e) => setLine(i, { unitPrice: e.target.value })} />
            <Input aria-label="Line discount" type="number" min={0} step="0.01" inputMode="decimal" placeholder="Disc." className="col-span-4 sm:col-span-1" value={l.discount} onChange={(e) => setLine(i, { discount: e.target.value })} />
            <div className="col-span-6 flex items-center justify-end gap-2 text-sm sm:col-span-2">
              <label className="flex items-center gap-1 text-xs text-slate-500" title="Apply tax"><input type="checkbox" checked={l.taxable} onChange={(e) => setLine(i, { taxable: e.target.checked })} /> tax</label>
              <span className="w-24 text-right font-medium tabular-nums">{Number(l.quantity) > 0 ? money(Math.max(0, lineGross(Number(l.quantity), toMinor(l.unitPrice || 0)) - toMinor(l.discount || 0)), currency) : '—'}</span>
              <button type="button" className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-red-600" aria-label="Remove line" onClick={() => onChange(lines.filter((_, n) => n !== i))}><Trash2 className="size-4" /></button>
            </div>
            {Object.entries(fieldErrors).filter(([k]) => k.startsWith(`items.${i}.`)).map(([k, v]) => <p key={k} className="col-span-12 text-xs text-red-600">{v}</p>)}
          </div>
        ))}
      </div>
      {fieldErrors.items && <p className="px-4 pb-2 text-xs text-red-600">{fieldErrors.items}</p>}
      <div className="flex flex-wrap gap-2 border-t border-slate-100 p-4">
        {(['LABOUR', 'PART', 'CONSUMABLE', 'TRANSPORT'] as const).map((k) => <Button key={k} size="sm" variant="secondary" onClick={() => onChange([...lines, blankLine(k)])}><Plus className="size-3.5" /> {statusLabel(k)}</Button>)}
        <Button size="sm" variant="outline" onClick={() => setPicking(true)}><Package className="size-3.5" /> Part from stock</Button>
      </div>
      <PartPicker open={picking} onClose={() => setPicking(false)} onPick={(it) => onChange([...lines.filter((l) => l.description.trim() || l.unitPrice), {
        kind: it.isConsumable ? 'CONSUMABLE' : 'PART', inventoryItemId: it.id, description: it.description, quantity: '1', unitPrice: String(fromMinor(it.sellingPrice)), discount: '', taxable: true,
      }])} />
    </>
  );
}
