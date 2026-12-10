'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Truck } from 'lucide-react';
import { api, type Page } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { InventoryItem } from '@/lib/billing-types';
import { money } from '@/lib/format';
import { ItemForm } from '@/components/inventory/item-form';
import { Badge, Button, ButtonLink, Card, DataTable, EmptyState, ErrorState, Input, PageHeader, Pagination, Select, Spinner, Tabs } from '@/components/ui';

type TabKey = 'all' | 'low' | 'inactive';

export default function InventoryPage() {
  const { can } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const [tab, setTab] = useState<TabKey>('all');
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['inventory', tab, q, category, page],
    queryFn: () => api.get<Page<InventoryItem> & { categories: string[] }>('/inventory', { q: q || undefined, category: category || undefined, lowStock: tab === 'low' ? 'true' : undefined, includeInactive: tab === 'inactive' ? 'true' : undefined, page, pageSize: 25 }),
  });
  const rows = tab === 'inactive' ? (data?.items ?? []).filter((i) => !i.isActive) : data?.items ?? [];
  return (
    <>
      <PageHeader title="Inventory" description="Spare parts and consumables. Stock moves through purchases, job cards and adjustments."
        actions={<div className="flex gap-2">
          {can('purchases.manage') && <ButtonLink href="/workshop/purchases" variant="secondary"><Truck className="size-4" /> Purchases</ButtonLink>}
          {can('inventory.write') && <Button onClick={() => setCreating(true)}><Plus className="size-4" /> New item</Button>}
        </div>} />
      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <Tabs value={tab} onChange={(v) => { setTab(v); setPage(1); }} tabs={[{ value: 'all', label: 'Active' }, { value: 'low', label: 'Low stock' }, { value: 'inactive', label: 'Inactive' }]} />
          <div className="flex gap-2">
            <Select aria-label="Category" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }} className="w-40"><option value="">All categories</option>{(data?.categories ?? []).map((c) => <option key={c}>{c}</option>)}</Select>
            <Input className="lg:w-64" placeholder="Part number, name, brand, model" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Search inventory" />
          </div>
        </div>
        {isLoading ? <Spinner /> : error || !data ? <ErrorState error={error} retry={refetch} /> : !rows.length ? <EmptyState title={tab === 'low' ? 'Nothing is low on stock' : 'No items'} description={tab === 'all' && !q ? 'Add your spare parts and consumables to start tracking stock.' : undefined} /> : (
          <>
            <DataTable rows={rows} rowHref={(r) => `/workshop/inventory/${r.id}`} columns={[
              { key: 'sku', header: 'Part no.', cell: (r) => <Link href={`/workshop/inventory/${r.id}`} className="font-semibold text-brand-700">{r.sku}</Link> },
              { key: 'd', header: 'Description', cell: (r) => <div><div>{r.description}</div><div className="text-xs text-slate-500">{[r.brand, r.compatibleEquipment].filter(Boolean).join(' · ')}</div></div> },
              { key: 'c', header: 'Category', hideSm: true, cell: (r) => r.category },
              { key: 'l', header: 'Location', hideSm: true, cell: (r) => r.storageLocation || '—' },
              { key: 'p', header: 'Price', hideSm: true, cell: (r) => <span className="tabular-nums">{money(r.sellingPrice)}</span> },
              { key: 's', header: 'Stock', cell: (r) => <Badge tone={r.currentStock <= 0 ? 'red' : r.isLow ? 'amber' : 'green'}>{r.currentStock} {r.unit}</Badge> },
            ]} />
            <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
          </>
        )}
      </Card>
      {creating && <ItemForm open onClose={() => setCreating(false)} onSaved={(i) => { qc.invalidateQueries({ queryKey: ['inventory'] }); router.push(`/workshop/inventory/${i.id}`); }} />}
    </>
  );
}
