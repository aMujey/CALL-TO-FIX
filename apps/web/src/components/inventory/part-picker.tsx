'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, type Page } from '@/lib/api';
import type { InventoryItem } from '@/lib/billing-types';
import { cn, money } from '@/lib/format';
import { Badge, EmptyState, Input, Modal, Spinner } from '@/components/ui';

/** Search the stock list and pick one item. */
export function PartPicker({ open, onClose, onPick, title = 'Choose a part from stock' }: { open: boolean; onClose: () => void; onPick: (item: InventoryItem) => void; title?: string }) {
  const [q, setQ] = useState('');
  const { data, isLoading } = useQuery({
    queryKey: ['inventory', 'picker', q],
    queryFn: () => api.get<Page<InventoryItem>>('/inventory', { q: q || undefined, pageSize: 30 }),
    enabled: open,
  });
  return (
    <Modal open={open} onClose={onClose} title={title} size="lg">
      <div className="space-y-3">
        <Input autoFocus placeholder="Search by part number, name, brand or model" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search stock" />
        {isLoading ? <Spinner /> : !data?.items.length ? <EmptyState title="No matching parts" description="Add the item under Inventory first, or describe it as a non-stock part." /> : (
          <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
            {data.items.map((i) => (
              <li key={i.id}>
                <button type="button" className="flex w-full items-center gap-3 px-2 py-2.5 text-left hover:bg-slate-50" onClick={() => { onPick(i); onClose(); }}>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{i.description}</div>
                    <div className="truncate text-xs text-slate-500">{i.sku}{i.brand ? ` · ${i.brand}` : ''}{i.compatibleEquipment ? ` · fits ${i.compatibleEquipment}` : ''}</div>
                  </div>
                  <div className="text-right text-sm">
                    <div className="tabular-nums">{money(i.sellingPrice)}</div>
                    <Badge tone={i.currentStock <= 0 ? 'red' : i.isLow ? 'amber' : 'green'} className={cn('mt-0.5')}>{i.currentStock} {i.unit}</Badge>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
