'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { api, type Page } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { InvoiceRow } from '@/lib/billing-types';
import { date, money } from '@/lib/format';
import { useAction } from '@/lib/use-action';
import { CustomerPicker, type CustomerRow } from '@/components/workshop/customer-picker';
import { Alert, Button, Card, DataTable, EmptyState, ErrorState, Input, Modal, PageHeader, Pagination, Spinner, StatusBadge, Tabs } from '@/components/ui';

const TABS = [
  { value: 'open', label: 'Unpaid' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'draft', label: 'Drafts' },
  { value: 'paid', label: 'Paid' },
  { value: 'void', label: 'Void' },
  { value: 'all', label: 'All' },
] as const;
type TabKey = (typeof TABS)[number]['value'];
const FILTER: Record<TabKey, Record<string, string>> = {
  open: { status: 'ISSUED', paymentStatus: 'UNPAID,PARTIALLY_PAID' },
  overdue: { overdue: 'true' },
  draft: { status: 'DRAFT' },
  paid: { status: 'ISSUED', paymentStatus: 'PAID,REFUNDED' },
  void: { status: 'VOID' },
  all: {},
};

export default function InvoicesPage() {
  const router = useRouter();
  const { can } = useAuth();
  const [tab, setTab] = useState<TabKey>('open');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [newOpen, setNewOpen] = useState(false);
  const [cust, setCust] = useState<CustomerRow | null>(null);
  const act = useAction();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['invoices', tab, q, page],
    queryFn: () => api.get<Page<InvoiceRow> & { sums: { total: number; balance: number } }>('/invoices', { ...FILTER[tab], q: q || undefined, page, pageSize: 25 }),
  });
  const create = async () => {
    if (!cust) return;
    const inv = await act.run('new', () => api.post<{ id: string }>('/invoices', { customerId: cust.id, items: [] }));
    if (inv) router.push(`/workshop/invoices/${inv.id}`);
  };
  return (
    <>
      <PageHeader title="Invoices" description="Invoices are normally created from a job card. Use a manual invoice for other charges."
        actions={can('invoices.write') ? <Button onClick={() => setNewOpen(true)}><Plus className="size-4" /> Manual invoice</Button> : undefined} />
      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <Tabs value={tab} onChange={(v) => { setTab(v); setPage(1); }} tabs={[...TABS]} />
          <Input className="lg:w-64" placeholder="Number, customer or job" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Search invoices" />
        </div>
        {isLoading ? <Spinner /> : error || !data ? <ErrorState error={error} retry={refetch} /> : !data.items.length ? <EmptyState title="No invoices here" /> : (
          <>
            {(tab === 'open' || tab === 'overdue') && <div className="border-b border-slate-100 px-5 py-3 text-sm text-slate-600">Outstanding in this list: <b className="tabular-nums">{money(data.sums.balance)}</b></div>}
            <DataTable rows={data.items} rowHref={(r) => `/workshop/invoices/${r.id}`} columns={[
              { key: 'n', header: 'Invoice', cell: (r) => <Link href={`/workshop/invoices/${r.id}`} className="font-semibold text-brand-700">{r.number ?? 'Draft'}</Link> },
              { key: 'c', header: 'Customer', cell: (r) => r.customer.name },
              { key: 'j', header: 'Job', hideSm: true, cell: (r) => r.jobCard?.number ?? '—' },
              { key: 'd', header: 'Issued', hideSm: true, cell: (r) => (r.issuedAt ? date(r.issuedAt) : '—') },
              { key: 'due', header: 'Due', hideSm: true, cell: (r) => (r.dueAt && r.status === 'ISSUED' ? date(r.dueAt) : '—') },
              { key: 't', header: 'Total', cell: (r) => <span className="tabular-nums">{money(r.total, r.currency)}</span> },
              { key: 'b', header: 'Balance', cell: (r) => <span className="tabular-nums">{money(r.balance, r.currency)}</span> },
              { key: 's', header: 'Status', cell: (r) => <StatusBadge status={r.status === 'ISSUED' ? r.paymentStatus : r.status} /> },
            ]} />
            <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
          </>
        )}
      </Card>
      <Modal open={newOpen} onClose={() => setNewOpen(false)} title="Manual invoice" footer={<><Button variant="ghost" onClick={() => setNewOpen(false)}>Close</Button><Button disabled={!cust} loading={act.busy === 'new'} onClick={create}>Create draft</Button></>}>
        <div className="space-y-4">
          {act.error && <Alert tone="error">{act.error}</Alert>}
          <p className="text-sm text-slate-600">For charges that are not part of a job card, such as a call-out fee. Stock used on jobs should be recorded on the job card instead.</p>
          <CustomerPicker value={cust} onChange={setCust} />
        </div>
      </Modal>
    </>
  );
}
