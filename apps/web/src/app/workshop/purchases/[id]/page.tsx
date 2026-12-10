'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { date, dateTime, money } from '@/lib/format';
import { useAction } from '@/lib/use-action';
import { ReasonModal } from '@/components/billing/payment-modals';
import { Alert, Button, Card, CardHeader, ErrorState, Input, PageHeader, Spinner, StatusBadge } from '@/components/ui';

interface Purchase {
  id: string; number: string; status: string; supplierRef: string; notes: string; orderedAt: string; receivedAt: string | null; total: number;
  supplier: { id: string; name: string; phone: string };
  items: { id: string; quantity: number; receivedQuantity: number; unitCost: number; inventoryItem: { id: string; sku: string; description: string; unit: string } }[];
}

export default function PurchasePage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const { data: p, isLoading, error, refetch } = useQuery({ queryKey: ['purchase', id], queryFn: () => api.get<Purchase>(`/purchases/${id}`) });
  const [recv, setRecv] = useState<Record<string, string>>({});
  const [cancel, setCancel] = useState(false);
  const act = useAction();
  if (isLoading) return <Spinner />;
  if (error || !p) return <ErrorState error={error} retry={refetch} />;
  const open = ['ORDERED', 'PARTIALLY_RECEIVED'].includes(p.status);
  const set = (n: Purchase) => { qc.setQueryData(['purchase', id], n); qc.invalidateQueries({ queryKey: ['purchases'] }); qc.invalidateQueries({ queryKey: ['inventory'] }); setRecv({}); };
  const items = Object.entries(recv).filter(([, q]) => Number(q) > 0).map(([purchaseItemId, q]) => ({ purchaseItemId, quantity: Number(q) }));
  const receiveAll = () => setRecv(Object.fromEntries(p.items.map((i) => [i.id, String(Math.max(0, i.quantity - i.receivedQuantity))])));
  return (
    <>
      <PageHeader title={<span className="flex items-center gap-2">{p.number} <StatusBadge status={p.status} className="text-sm" /></span>} description={`${p.supplier.name}${p.supplierRef ? ` · ref ${p.supplierRef}` : ''} · ordered ${date(p.orderedAt)}`} back={{ href: '/workshop/purchases', label: 'Purchases' }}
        actions={p.status === 'ORDERED' ? <Button variant="ghost" onClick={() => setCancel(true)}>Cancel order</Button> : undefined} />
      {act.error && <Alert tone="error" className="mb-4">{act.error}</Alert>}
      <Card>
        <CardHeader title="Items" description={open ? 'Enter the quantity that arrived and press Receive. Stock is added to inventory straight away.' : p.receivedAt ? `Fully received ${dateTime(p.receivedAt)}` : undefined}
          actions={open ? <Button size="sm" variant="secondary" onClick={receiveAll}>Fill all outstanding</Button> : undefined} />
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-5 py-2 text-left">Item</th><th className="px-3 py-2 text-right">Ordered</th><th className="px-3 py-2 text-right">Received</th><th className="px-3 py-2 text-right">Unit cost</th>{open && <th className="px-5 py-2 text-right">Receive now</th>}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {p.items.map((i) => (
                <tr key={i.id}>
                  <td className="px-5 py-2.5"><Link href={`/workshop/inventory/${i.inventoryItem.id}`} className="font-medium text-brand-700">{i.inventoryItem.description}</Link><div className="text-xs text-slate-500">{i.inventoryItem.sku}</div></td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{i.quantity} {i.inventoryItem.unit}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{i.receivedQuantity}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{money(i.unitCost)}</td>
                  {open && <td className="px-5 py-2.5 text-right">{i.receivedQuantity < i.quantity ? <Input aria-label={`Receive ${i.inventoryItem.description}`} className="ml-auto w-24 text-right" type="number" min={0} step="0.001" value={recv[i.id] ?? ''} onChange={(e) => setRecv({ ...recv, [i.id]: e.target.value })} /> : <span className="text-xs text-emerald-700">Complete</span>}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-slate-100 p-4">
          <span className="text-sm">Order total <b className="tabular-nums">{money(p.total)}</b></span>
          {open && <Button disabled={!items.length} loading={act.busy === 'recv'} onClick={() => act.run('recv', () => api.post<Purchase>(`/purchases/${id}/receive`, { items })).then((r) => r && set(r))}>Receive</Button>}
        </div>
      </Card>
      <ReasonModal open={cancel} onClose={() => setCancel(false)} title="Cancel purchase order" confirm="Cancel order" danger onSubmit={(reason) => api.post<Purchase>(`/purchases/${id}/cancel`, { reason }).then(set)} />
    </>
  );
}
