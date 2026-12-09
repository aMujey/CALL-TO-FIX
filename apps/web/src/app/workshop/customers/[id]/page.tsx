'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Pencil, Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { date, dateTime, equipmentName, money, statusLabel } from '@/lib/format';
import { CustomerForm, type CustomerRow } from '@/components/workshop/customer-picker';
import { EquipmentForm } from '@/components/equipment/equipment-form';
import { Badge, Button, ButtonLink, Card, CardHeader, DescriptionList, ErrorState, Modal, PageHeader, Spinner, StatusBadge, Tabs } from '@/components/ui';

interface CustomerDetail extends CustomerRow {
  address: string;
  notes: string | null;
  createdAt: string;
  user: { id: string; lastLoginAt: string | null; status: string } | null;
  equipment: { id: string; code: string; name: string | null; brand: string; model: string; serialNumber: string; isActive: boolean; category: { name: string } }[];
  serviceRequests: { id: string; number: string; status: string; createdAt: string; service: { name: string } }[];
  jobCards: { id: string; number: string; status: string; receivedAt: string; service: { name: string } }[];
  invoices: { id: string; number: string; total: number; balance: number; paymentStatus: string; issuedAt: string; currency: string }[];
  communications: { id: string; channel: string; subject: string; status: string; recipient: string; createdAt: string; lastError: string | null }[];
  outstanding: number;
}
type Tab = 'equipment' | 'requests' | 'jobs' | 'invoices' | 'comms';

export default function CustomerPage() {
  const { id } = useParams<{ id: string }>();
  const { can, me } = useAuth();
  const [tab, setTab] = useState<Tab>('equipment');
  const [edit, setEdit] = useState(false);
  const [addEq, setAddEq] = useState(false);
  const { data: c, isLoading, error, refetch } = useQuery({ queryKey: ['customer', id], queryFn: () => api.get<CustomerDetail>(`/customers/${id}`) });
  if (isLoading) return <Spinner />;
  if (error || !c) return <ErrorState error={error} retry={refetch} />;
  return (
    <>
      <PageHeader title={c.name} description={`${c.code} · customer since ${date(c.createdAt)}`} back={{ href: '/workshop/customers', label: 'Customers' }}
        actions={<div className="flex gap-2">
          {can('requests.manage') && <ButtonLink variant="secondary" href="/workshop/requests/new">New request</ButtonLink>}
          {can('customers.write') && <Button variant="secondary" onClick={() => setEdit(true)}><Pencil className="size-4" /> Edit</Button>}
        </div>} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader title="Contact" />
          <div className="p-5">
            <DescriptionList cols={1} items={[
              { label: 'Mobile', value: <a href={`tel:${c.mobile}`} className="text-brand-700">{c.mobile}</a> },
              { label: 'Email', value: c.email || '—' },
              { label: 'Island / address', value: [c.island, c.address].filter(Boolean).join(', ') || '—' },
              { label: 'Type', value: c.customerType === 'COMPANY' ? `Company · ${c.companyName}` : 'Individual' },
              { label: 'Portal account', value: c.user ? <span>Registered{c.user.lastLoginAt ? `, last login ${dateTime(c.user.lastLoginAt)}` : ''}</span> : 'Walk-in (no login yet)' },
              { label: 'Outstanding balance', value: <span className={c.outstanding ? 'font-semibold text-red-600' : ''}>{money(c.outstanding, me.business.currency)}</span> },
              ...(c.notes ? [{ label: 'Internal notes', value: c.notes }] : []),
            ]} />
          </div>
        </Card>
        <Card className="lg:col-span-2">
          <div className="px-4 pt-3"><Tabs value={tab} onChange={setTab} tabs={[
            { value: 'equipment', label: 'Equipment', count: c.equipment.length },
            { value: 'requests', label: 'Requests', count: c.serviceRequests.length },
            { value: 'jobs', label: 'Job cards', count: c.jobCards.length },
            { value: 'invoices', label: 'Invoices', count: c.invoices.length },
            { value: 'comms', label: 'Messages', count: c.communications.length },
          ]} /></div>
          {tab === 'equipment' && (
            <>
              {can('equipment.write') && <div className="flex justify-end px-4 pt-3"><Button size="sm" variant="secondary" onClick={() => setAddEq(true)}><Plus className="size-4" /> Add equipment</Button></div>}
              <ul className="divide-y divide-slate-100">
                {!c.equipment.length && <li className="px-5 py-8 text-center text-sm text-slate-500">No equipment registered.</li>}
                {c.equipment.map((e) => <li key={e.id}><Link href={`/workshop/equipment/${e.id}`} className="flex items-center justify-between px-5 py-3 hover:bg-slate-50"><div><div className="text-sm font-medium">{equipmentName(e)}</div><div className="text-xs text-slate-500">{e.code} · {e.category.name}{e.serialNumber ? ` · S/N ${e.serialNumber}` : ''}</div></div>{!e.isActive && <Badge>Archived</Badge>}</Link></li>)}
              </ul>
            </>
          )}
          {tab === 'requests' && <SimpleList rows={c.serviceRequests.map((r) => ({ id: r.id, href: `/workshop/requests/${r.id}`, title: `${r.number} · ${r.service.name}`, sub: dateTime(r.createdAt), status: r.status }))} />}
          {tab === 'jobs' && <SimpleList rows={c.jobCards.map((j) => ({ id: j.id, href: `/workshop/jobs/${j.id}`, title: `${j.number} · ${j.service.name}`, sub: dateTime(j.receivedAt), status: j.status }))} />}
          {tab === 'invoices' && <SimpleList rows={c.invoices.map((i) => ({ id: i.id, title: `${i.number} · ${money(i.total, i.currency)}`, sub: `${date(i.issuedAt)} · balance ${money(i.balance, i.currency)}`, status: i.paymentStatus }))} />}
          {tab === 'comms' && <SimpleList rows={c.communications.map((m) => ({ id: m.id, title: m.subject, sub: `${statusLabel(m.channel)} to ${m.recipient} · ${dateTime(m.createdAt)}${m.lastError ? ` · ${m.lastError}` : ''}`, status: m.status }))} />}
        </Card>
      </div>
      {edit && <CustomerForm open existing={c} onClose={() => setEdit(false)} onSaved={() => refetch()} />}
      <Modal open={addEq} onClose={() => setAddEq(false)} title="Add equipment" size="lg">
        <EquipmentForm customerId={c.id} onSaved={() => { setAddEq(false); refetch(); }} />
      </Modal>
    </>
  );
}

function SimpleList({ rows }: { rows: { id: string; href?: string; title: string; sub: string; status: string }[] }) {
  if (!rows.length) return <p className="px-5 py-8 text-center text-sm text-slate-500">Nothing yet.</p>;
  return (
    <ul className="divide-y divide-slate-100">
      {rows.map((r) => {
        const inner = <><div><div className="text-sm font-medium">{r.title}</div><div className="text-xs text-slate-500">{r.sub}</div></div><StatusBadge status={r.status} /></>;
        return <li key={r.id}>{r.href ? <Link href={r.href} className="flex items-center justify-between px-5 py-3 hover:bg-slate-50">{inner}</Link> : <div className="flex items-center justify-between px-5 py-3">{inner}</div>}</li>;
      })}
    </ul>
  );
}
