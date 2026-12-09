'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import { api, type Page } from '@/lib/api';
import { equipmentName } from '@/lib/format';
import type { EquipmentSummary } from '@/lib/types';
import { CategoryIcon } from '@/components/icons';
import { Card, EmptyState, ErrorState, Input, PageHeader, Pagination, Spinner } from '@/components/ui';
import { buttonClass } from '@/components/ui/styles';

export default function MyEquipmentPage() {
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['my-equipment', page, q],
    queryFn: () => api.get<Page<EquipmentSummary>>('/equipment', { page, pageSize: 12, q }),
  });
  return (
    <>
      <PageHeader
        title="My Equipment"
        description="Every item keeps its own service history, warranty and maintenance schedule."
        actions={<Link href="/portal/equipment/new" className={buttonClass('accent')}><Plus className="size-4" /> Register equipment</Link>}
      />
      <div className="relative mb-4 max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
        <Input placeholder="Search brand, model, serial…" className="pl-9" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Search equipment" />
      </div>
      {isLoading ? <Spinner /> : error ? <ErrorState error={error} retry={refetch} /> : !data?.items.length ? (
        <Card>
          <EmptyState
            title={q ? 'No equipment matches your search' : 'No equipment registered yet'}
            description="Register your motorbike, AC, washing machine or other equipment to request services and keep its history."
            action={<Link href="/portal/equipment/new" className={buttonClass('accent')}>Register equipment</Link>}
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.items.map((e) => (
              <Link key={e.id} href={`/portal/equipment/${e.id}`}>
                <Card className="flex h-full gap-4 p-4 transition hover:border-brand-300 hover:shadow-md">
                  <div className="size-16 shrink-0 overflow-hidden rounded-lg bg-brand-50">
                    {e.attachments[0] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={`/api/v1/files/${e.attachments[0].id}`} alt="" className="size-full object-cover" />
                    ) : (
                      <div className="grid size-full place-items-center text-brand-600"><CategoryIcon name={e.category.icon} className="size-7" /></div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{equipmentName(e)}</div>
                    <div className="truncate text-sm text-slate-500">{e.category.name}{e.type ? ` · ${e.type.name}` : ''}</div>
                    <div className="mt-1 text-xs text-slate-400">{e.code} · {e._count.jobCards} job{e._count.jobCards === 1 ? '' : 's'}</div>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
          <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
        </>
      )}
    </>
  );
}
