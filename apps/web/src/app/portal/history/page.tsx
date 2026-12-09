'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { api, type Page } from '@/lib/api';
import { equipmentName } from '@/lib/format';
import type { EquipmentSummary } from '@/lib/types';
import { CategoryIcon } from '@/components/icons';
import { Card, EmptyState, ErrorState, PageHeader, Spinner } from '@/components/ui';

/** Service history is kept per equipment item; this page is the entry point to each item's history. */
export default function HistoryPage() {
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['my-equipment', 'history'], queryFn: () => api.get<Page<EquipmentSummary>>('/equipment', { pageSize: 100, includeArchived: true }) });
  return (
    <>
      <PageHeader title="Service History" description="Choose an equipment item to see every request, repair, part and invoice." />
      {isLoading ? <Spinner /> : error ? <ErrorState error={error} retry={refetch} /> : !data?.items.length ? <Card><EmptyState title="No equipment yet" /></Card> : (
        <Card>
          <ul className="divide-y divide-slate-100">
            {data.items.map((e) => (
              <li key={e.id}>
                <Link href={`/portal/equipment/${e.id}`} className="flex items-center justify-between gap-3 px-5 py-4 hover:bg-slate-50">
                  <span className="flex items-center gap-3">
                    <CategoryIcon name={e.category.icon} className="size-5 text-brand-600" />
                    <span>
                      <span className="block font-medium">{equipmentName(e)}{!e.isActive && <span className="ml-2 text-xs text-slate-400">(archived)</span>}</span>
                      <span className="block text-xs text-slate-500">{e.code}</span>
                    </span>
                  </span>
                  <span className="text-sm text-slate-500">{e._count.serviceRequests} request{e._count.serviceRequests === 1 ? '' : 's'} · {e._count.jobCards} job{e._count.jobCards === 1 ? '' : 's'}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
