'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { api, type Page } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { CustomerForm, type CustomerRow } from '@/components/workshop/customer-picker';
import { Button, Card, DataTable, EmptyState, ErrorState, Input, PageHeader, Pagination, Spinner } from '@/components/ui';

export default function CustomersPage() {
  const router = useRouter();
  const { can } = useAuth();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['customers', q, page], queryFn: () => api.get<Page<CustomerRow>>('/customers', { q, page, pageSize: 25 }) });
  return (
    <>
      <PageHeader title="Customers" actions={can('customers.write') ? <Button onClick={() => setCreating(true)}>New customer</Button> : undefined} />
      <Card>
        <div className="border-b border-slate-100 p-4">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <Input className="pl-9" placeholder="Name, mobile, email, company or customer ID" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Search customers" />
          </div>
        </div>
        {isLoading ? <Spinner /> : error || !data ? <ErrorState error={error} retry={refetch} /> : !data.items.length ? <EmptyState title="No customers found" /> : (
          <>
            <DataTable rows={data.items} rowHref={(c) => `/workshop/customers/${c.id}`} columns={[
              { key: 'n', header: 'Customer', cell: (c) => <Link href={`/workshop/customers/${c.id}`} className="font-semibold text-brand-700">{c.name}</Link> },
              { key: 'code', header: 'ID', hideSm: true, cell: (c) => c.code },
              { key: 'm', header: 'Mobile', cell: (c) => c.mobile },
              { key: 'i', header: 'Island', hideSm: true, cell: (c) => c.island || '—' },
              { key: 'e', header: 'Equipment', hideSm: true, cell: (c) => c._count?.equipment ?? 0 },
              { key: 'j', header: 'Jobs', hideSm: true, cell: (c) => c._count?.jobCards ?? 0 },
            ]} />
            <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
          </>
        )}
      </Card>
      {creating && <CustomerForm open onClose={() => setCreating(false)} onSaved={(c) => router.push(`/workshop/customers/${c.id}`)} />}
    </>
  );
}
