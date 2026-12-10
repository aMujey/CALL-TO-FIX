'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fromMinor, toMinor } from '@ctf/shared';
import { api } from '@/lib/api';
import type { InventoryItem, Supplier } from '@/lib/billing-types';
import { useAction } from '@/lib/use-action';
import { Alert, Button, Field, Input, Modal, Select } from '@/components/ui';

export function useSuppliers(includeInactive = false) {
  return useQuery({ queryKey: ['suppliers', includeInactive], queryFn: () => api.get<Supplier[]>('/suppliers', { includeInactive: includeInactive ? 'true' : undefined }) });
}

export function ItemForm({ open, onClose, onSaved, existing }: { open: boolean; onClose: () => void; onSaved: (i: InventoryItem) => void; existing?: InventoryItem }) {
  const { data: suppliers } = useSuppliers();
  const [v, setV] = useState({
    sku: existing?.sku ?? '', description: existing?.description ?? '', category: existing?.category ?? 'Spare part', brand: existing?.brand ?? '',
    compatibleEquipment: existing?.compatibleEquipment ?? '', supplierId: existing?.supplierId ?? '', unit: existing?.unit ?? 'pcs',
    purchasePrice: existing ? String(fromMinor(existing.purchasePrice)) : '', sellingPrice: existing ? String(fromMinor(existing.sellingPrice)) : '',
    minimumStock: existing ? String(existing.minimumStock) : '0', storageLocation: existing?.storageLocation ?? '', isConsumable: existing?.isConsumable ?? false,
    isActive: existing?.isActive ?? true, openingStock: '0',
  });
  const act = useAction();
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value });
  const save = async () => {
    const body = {
      sku: v.sku, description: v.description, category: v.category, brand: v.brand, compatibleEquipment: v.compatibleEquipment, supplierId: v.supplierId || null,
      unit: v.unit, purchasePrice: toMinor(v.purchasePrice || 0), sellingPrice: toMinor(v.sellingPrice || 0), minimumStock: Number(v.minimumStock) || 0,
      storageLocation: v.storageLocation, isConsumable: v.isConsumable, isActive: v.isActive,
      ...(existing ? {} : { openingStock: Number(v.openingStock) || 0 }),
    };
    const r = await act.run('save', () => (existing ? api.patch<InventoryItem>(`/inventory/${existing.id}`, body) : api.post<InventoryItem>('/inventory', body)));
    if (r) { onSaved(r); onClose(); }
  };
  const fe = act.fieldErrors;
  return (
    <Modal open={open} onClose={onClose} size="lg" title={existing ? 'Edit item' : 'New inventory item'} footer={<><Button variant="ghost" onClick={onClose}>Close</Button><Button loading={act.busy === 'save'} onClick={save}>{existing ? 'Save' : 'Add item'}</Button></>}>
      <div className="space-y-4">
        {act.error && <Alert tone="error">{act.error}</Alert>}
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Part number / SKU" required error={fe.sku}>{(id) => <Input id={id} value={v.sku} onChange={set('sku')} />}</Field>
          <Field label="Description" required error={fe.description} className="sm:col-span-2">{(id) => <Input id={id} value={v.description} onChange={set('description')} />}</Field>
          <Field label="Category" error={fe.category}>{(id) => <Input id={id} value={v.category} onChange={set('category')} list="inv-cats" />}</Field>
          <Field label="Brand">{(id) => <Input id={id} value={v.brand} onChange={set('brand')} />}</Field>
          <Field label="Unit" error={fe.unit}>{(id) => <Input id={id} value={v.unit} onChange={set('unit')} placeholder="pcs, litre, set" />}</Field>
          <Field label="Fits (compatible equipment)" className="sm:col-span-2">{(id) => <Input id={id} value={v.compatibleEquipment} onChange={set('compatibleEquipment')} placeholder="e.g. Honda Dio, Yamaha Ray ZR" />}</Field>
          <Field label="Supplier" error={fe.supplierId}>{(id) => <Select id={id} value={v.supplierId} onChange={set('supplierId')}><option value="">None</option>{(suppliers ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>}</Field>
          <Field label="Cost price (MVR)" error={fe.purchasePrice}>{(id) => <Input id={id} type="number" min={0} step="0.01" value={v.purchasePrice} onChange={set('purchasePrice')} />}</Field>
          <Field label="Selling price (MVR)" error={fe.sellingPrice}>{(id) => <Input id={id} type="number" min={0} step="0.01" value={v.sellingPrice} onChange={set('sellingPrice')} />}</Field>
          <Field label="Minimum stock" hint="Alert when stock falls to this level" error={fe.minimumStock}>{(id) => <Input id={id} type="number" min={0} step="0.001" value={v.minimumStock} onChange={set('minimumStock')} />}</Field>
          <Field label="Storage location">{(id) => <Input id={id} value={v.storageLocation} onChange={set('storageLocation')} placeholder="Shelf B2" />}</Field>
          {!existing && <Field label="Opening stock" hint="Quantity on the shelf today" error={fe.openingStock}>{(id) => <Input id={id} type="number" min={0} step="0.001" value={v.openingStock} onChange={set('openingStock')} />}</Field>}
        </div>
        <div className="flex flex-wrap gap-6 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={v.isConsumable} onChange={(e) => setV({ ...v, isConsumable: e.target.checked })} /> Consumable (oil, grease, gas)</label>
          {existing && <label className="flex items-center gap-2"><input type="checkbox" checked={v.isActive} onChange={(e) => setV({ ...v, isActive: e.target.checked })} /> Active</label>}
        </div>
        {existing && <p className="text-xs text-slate-500">Stock levels are changed with an adjustment, a purchase receipt or by recording parts on a job, so every change is in the stock ledger.</p>}
      </div>
    </Modal>
  );
}

export function AdjustModal({ item, open, onClose, onSaved }: { item: InventoryItem; open: boolean; onClose: () => void; onSaved: (i: InventoryItem) => void }) {
  const [v, setV] = useState({ type: 'ADJUSTMENT', direction: '-', quantity: '', reason: '', reference: '' });
  const act = useAction();
  const save = async () => {
    const q = Number(v.quantity) || 0;
    const quantity = v.type === 'ADJUSTMENT' ? (v.direction === '-' ? -q : q) : q;
    const r = await act.run('adj', () => api.post<InventoryItem>(`/inventory/${item.id}/adjust`, { type: v.type, quantity, reason: v.reason, reference: v.reference }));
    if (r) { onSaved(r); onClose(); }
  };
  return (
    <Modal open={open} onClose={onClose} size="sm" title="Adjust stock" footer={<><Button variant="ghost" onClick={onClose}>Back</Button><Button loading={act.busy === 'adj'} onClick={save}>Save adjustment</Button></>}>
      <div className="space-y-4">
        {act.error && <Alert tone="error">{act.error}</Alert>}
        <p className="text-sm text-slate-600">{item.description}: <b>{item.currentStock} {item.unit}</b> in stock</p>
        <Field label="Type">{(id) => <Select id={id} value={v.type} onChange={(e) => setV({ ...v, type: e.target.value })}><option value="ADJUSTMENT">Stock count correction</option><option value="DAMAGED">Damaged / written off</option><option value="RETURN_TO_SUPPLIER">Returned to supplier</option></Select>}</Field>
        <div className="grid grid-cols-3 gap-3">
          {v.type === 'ADJUSTMENT' && <Field label="Change">{(id) => <Select id={id} value={v.direction} onChange={(e) => setV({ ...v, direction: e.target.value })}><option value="-">Remove</option><option value="+">Add</option></Select>}</Field>}
          <Field label={`Quantity (${item.unit})`} required error={act.fieldErrors.quantity} className={v.type === 'ADJUSTMENT' ? 'col-span-2' : 'col-span-3'}>{(id) => <Input id={id} type="number" min={0} step="0.001" value={v.quantity} onChange={(e) => setV({ ...v, quantity: e.target.value })} />}</Field>
        </div>
        <Field label="Reason" required error={act.fieldErrors.reason}>{(id) => <Input id={id} value={v.reason} onChange={(e) => setV({ ...v, reason: e.target.value })} placeholder="e.g. Monthly stock count" />}</Field>
        <Field label="Reference">{(id) => <Input id={id} value={v.reference} onChange={(e) => setV({ ...v, reference: e.target.value })} />}</Field>
      </div>
    </Modal>
  );
}
