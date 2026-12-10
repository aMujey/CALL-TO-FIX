'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type Page } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { InventoryItem } from '@/lib/billing-types';
import { date, dateTime, money, statusLabel } from '@/lib/format';
import { AdjustModal, ItemForm } from '@/components/inventory/item-form';
import { Badge, Button, Card, CardHeader, DataTable, DescriptionList, EmptyState, ErrorState, PageHeader, Pagination, Spinner } from '@/components/ui';

type Detail = InventoryItem & { onOrder: number; recentIssues: { id: string; quantity: number; createdAt: string; jobCard: { id: string; number: string } }[] };
interface Move { id: string; type: string; quantity: number; balanceAfter: number; unitCost: number; reference: string; reason: string; createdAt: string; createdBy: string; jobCard: { id: string; number: string } | null; purchase: { id: string; number: string } | null }

export default function InventoryItemPage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useAuth();
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [edit, setEdit] = useState(false);
  const [adjust, setAdjust] = useState(false);
  const { data: item, isLoading, error, refetch } = useQuery({ queryKey: ['inventory-item', id], queryFn: () => api.get<Detail>(`/inventory/${id}`) });
  const ledger = useQuery({ queryKey: ['inventory-ledger', id, page], queryFn: () => api.get<Page<Move>>(`/inventory/${id}/transactions`, { page }), enabled: can('inventory.read') });
  if (isLoading) return <Spinner />;
  if (error || !item) return <ErrorState error={error} retry={refetch} />;
  const saved = () => { refetch(); ledger.refetch(); qc.invalidateQueries({ queryKey: ['inventory'] }); };
  return (
    <>
      <PageHeader title={item.description} description={`${item.sku}${item.isActive ? '' : ' · inactive'}`} back={{ href: '/workshop/inventory', label: 'Inventory' }}
        actions={<div className="flex gap-2">
          {can('inventory.adjust') && <Button variant="secondary" onClick={() => setAdjust(true)}>Adjust stock</Button>}
          {can('inventory.write') && <Button variant="secondary" onClick={() => setEdit(true)}>Edit</Button>}
        </div>} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card>
            <CardHeader title="Stock ledger" description="Every stock movement, newest first. Entries cannot be edited or deleted." />
            {ledger.isLoading ? <Spinner /> : !ledger.data?.items.length ? <EmptyState title="No movements yet" /> : (
              <>
                <DataTable rows={ledger.data.items} columns={[
                  { key: 'd', header: 'Date', cell: (m) => dateTime(m.createdAt) },
                  { key: 't', header: 'Movement', cell: (m) => <div><div>{statusLabel(m.type)}</div><div className="text-xs text-slate-500">
                    {m.jobCard && <Link className="text-brand-700" href={`/workshop/jobs/${m.jobCard.id}`}>{m.jobCard.number}</Link>}
                    {m.purchase && <Link className="text-brand-700" href={`/workshop/purchases/${m.purchase.id}`}>{m.purchase.number}</Link>}
                    {[m.reason, m.createdBy].filter(Boolean).map((x) => ` · ${x}`)}
                  </div></div> },
                  { key: 'q', header: 'Qty', cell: (m) => <span className={`tabular-nums ${m.quantity < 0 ? 'text-red-700' : 'text-emerald-700'}`}>{m.quantity > 0 ? '+' : ''}{m.quantity}</span> },
                  { key: 'b', header: 'Balance', cell: (m) => <span className="tabular-nums">{m.balanceAfter}</span> },
                ]} />
                <Pagination page={ledger.data.page} pages={ledger.data.pages} total={ledger.data.total} onPage={setPage} />
              </>
            )}
          </Card>
        </div>
        <div className="space-y-5">
          <Card className="p-5">
            <div className="text-xs font-semibold uppercase text-slate-500">In stock</div>
            <div className="mt-1 flex items-center gap-2 text-3xl font-bold tabular-nums">{item.currentStock} <span className="text-base font-medium text-slate-500">{item.unit}</span></div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {item.isLow && <Badge tone="amber">Low stock (minimum {item.minimumStock})</Badge>}
              {item.onOrder > 0 && <Badge tone="brand">{item.onOrder} on order</Badge>}
            </div>
          </Card>
          <Card>
            <CardHeader title="Details" />
            <div className="px-5 pb-5"><DescriptionList cols={1} items={[
              { label: 'Category', value: item.category },
              { label: 'Brand', value: item.brand || '—' },
              { label: 'Fits', value: item.compatibleEquipment || '—' },
              { label: 'Supplier', value: item.supplier?.name ?? '—' },
              { label: 'Cost price', value: money(item.purchasePrice) },
              { label: 'Selling price', value: money(item.sellingPrice) },
              { label: 'Location', value: item.storageLocation || '—' },
            ]} /></div>
          </Card>
          {!!item.recentIssues.length && (
            <Card>
              <CardHeader title="Recently used on" />
              <ul className="divide-y divide-slate-100">{item.recentIssues.map((p) => <li key={p.id}><Link href={`/workshop/jobs/${p.jobCard.id}`} className="flex justify-between px-5 py-2.5 text-sm hover:bg-slate-50"><span className="font-medium text-brand-700">{p.jobCard.number}</span><span className="text-slate-500">{p.quantity} · {date(p.createdAt)}</span></Link></li>)}</ul>
            </Card>
          )}
        </div>
      </div>
      {edit && <ItemForm open existing={item} onClose={() => setEdit(false)} onSaved={saved} />}
      {adjust && <AdjustModal open item={item} onClose={() => setAdjust(false)} onSaved={saved} />}
    </>
  );
}
