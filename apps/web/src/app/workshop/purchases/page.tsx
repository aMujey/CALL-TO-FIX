'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Package, Plus, Trash2 } from 'lucide-react';
import { lineGross, toMinor, fromMinor } from '@ctf/shared';
import { api, type Page } from '@/lib/api';
import type { InventoryItem } from '@/lib/billing-types';
import { date, money } from '@/lib/format';
import { useAction } from '@/lib/use-action';
import { useSuppliers } from '@/components/inventory/item-form';
import { PartPicker } from '@/components/inventory/part-picker';
import { Alert, Button, ButtonLink, Card, DataTable, EmptyState, ErrorState, Field, Input, Modal, PageHeader, Pagination, Select, Spinner, StatusBadge, Tabs } from '@/components/ui';

interface Row { id: string; number: string; status: string; supplierRef: string; orderedAt: string; total: number; supplier: { id: string; name: string }; _count: { items: number } }
type Line = { item: InventoryItem; quantity: string; unitCost: string };

function NewPurchase({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { data: suppliers } = useSuppliers();
  const [supplierId, setSupplierId] = useState('');
  const [supplierRef, setSupplierRef] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [picking, setPicking] = useState(false);
  const act = useAction();
  const total = lines.reduce((a, l) => a + lineGross(Number(l.quantity) || 0, toMinor(l.unitCost || 0)), 0);
  const save = async () => {
    const p = await act.run('save', () => api.post<{ id: string }>('/purchases', { supplierId, supplierRef, items: lines.map((l) => ({ inventoryItemId: l.item.id, quantity: Number(l.quantity) || 0, unitCost: toMinor(l.unitCost || 0) })) }));
    if (p) router.push(`/workshop/purchases/${p.id}`);
  };
  return (
    <Modal open onClose={onClose} size="lg" title="New purchase order" footer={<><Button variant="ghost" onClick={onClose}>Close</Button><Button disabled={!lines.length || !supplierId} loading={act.busy === 'save'} onClick={save}>Create order</Button></>}>
      <div className="space-y-4">
        {act.error && <Alert tone="error">{act.error}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Supplier" required error={act.fieldErrors.supplierId}>{(id) => <Select id={id} value={supplierId} onChange={(e) => setSupplierId(e.target.value)}><option value="">Choose…</option>{(suppliers ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>}</Field>
          <Field label="Supplier reference" hint="Their quote or invoice number">{(id) => <Input id={id} value={supplierRef} onChange={(e) => setSupplierRef(e.target.value)} />}</Field>
        </div>
        {!suppliers?.length && <p className="text-sm text-slate-500">No suppliers yet. <Link className="text-brand-700 underline" href="/workshop/suppliers">Add a supplier</Link> first.</p>}
        <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {lines.map((l, i) => (
            <div key={l.item.id} className="grid grid-cols-12 items-center gap-2 p-3">
              <div className="col-span-12 text-sm sm:col-span-6"><div className="font-medium">{l.item.description}</div><div className="text-xs text-slate-500">{l.item.sku} · {l.item.currentStock} {l.item.unit} in stock</div></div>
              <Input aria-label="Quantity" className="col-span-4 sm:col-span-2" type="number" min={0} step="0.001" value={l.quantity} onChange={(e) => setLines(lines.map((x, n) => (n === i ? { ...x, quantity: e.target.value } : x)))} />
              <Input aria-label="Unit cost" className="col-span-5 sm:col-span-3" type="number" min={0} step="0.01" placeholder="Unit cost" value={l.unitCost} onChange={(e) => setLines(lines.map((x, n) => (n === i ? { ...x, unitCost: e.target.value } : x)))} />
              <button className="col-span-3 justify-self-end rounded p-1 text-slate-400 hover:text-red-600 sm:col-span-1" aria-label="Remove" onClick={() => setLines(lines.filter((_, n) => n !== i))}><Trash2 className="size-4" /></button>
            </div>
          ))}
          {!lines.length && <p className="p-4 text-center text-sm text-slate-500">Add the items you are ordering.</p>}
        </div>
        {act.fieldErrors.items && <p className="text-xs text-red-600">{act.fieldErrors.items}</p>}
        <div className="flex items-center justify-between">
          <Button size="sm" variant="secondary" onClick={() => setPicking(true)}><Package className="size-4" /> Add item</Button>
          <span className="text-sm">Total <b className="tabular-nums">{money(total)}</b></span>
        </div>
      </div>
      <PartPicker open={picking} onClose={() => setPicking(false)} title="Add item to order" onPick={(it) => !lines.some((l) => l.item.id === it.id) && setLines([...lines, { item: it, quantity: '1', unitCost: String(fromMinor(it.purchasePrice)) }])} />
    </Modal>
  );
}

export default function PurchasesPage() {
  const [tab, setTab] = useState('ORDERED,PARTIALLY_RECEIVED');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['purchases', tab, q, page], queryFn: () => api.get<Page<Row>>('/purchases', { status: tab || undefined, q: q || undefined, page }) });
  return (
    <>
      <PageHeader title="Purchases" description="Order stock from suppliers and receive it into inventory." back={{ href: '/workshop/inventory', label: 'Inventory' }}
        actions={<div className="flex gap-2"><ButtonLink href="/workshop/suppliers" variant="secondary">Suppliers</ButtonLink><Button onClick={() => setCreating(true)}><Plus className="size-4" /> New order</Button></div>} />
      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <Tabs value={tab} onChange={(v) => { setTab(v); setPage(1); }} tabs={[{ value: 'ORDERED,PARTIALLY_RECEIVED', label: 'To receive' }, { value: 'RECEIVED', label: 'Received' }, { value: 'CANCELLED', label: 'Cancelled' }, { value: '', label: 'All' }]} />
          <Input className="lg:w-64" placeholder="PO number, supplier, reference" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Search purchases" />
        </div>
        {isLoading ? <Spinner /> : error || !data ? <ErrorState error={error} retry={refetch} /> : !data.items.length ? <EmptyState title="No purchase orders" /> : (
          <>
            <DataTable rows={data.items} rowHref={(r) => `/workshop/purchases/${r.id}`} columns={[
              { key: 'n', header: 'Order', cell: (r) => <Link href={`/workshop/purchases/${r.id}`} className="font-semibold text-brand-700">{r.number}</Link> },
              { key: 's', header: 'Supplier', cell: (r) => r.supplier.name },
              { key: 'd', header: 'Ordered', hideSm: true, cell: (r) => date(r.orderedAt) },
              { key: 'i', header: 'Items', hideSm: true, cell: (r) => r._count.items },
              { key: 't', header: 'Total', cell: (r) => <span className="tabular-nums">{money(r.total)}</span> },
              { key: 'st', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
            ]} />
            <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
          </>
        )}
      </Card>
      {creating && <NewPurchase onClose={() => setCreating(false)} />}
    </>
  );
}
