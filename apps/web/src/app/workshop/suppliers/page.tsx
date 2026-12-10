'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { Supplier } from '@/lib/billing-types';
import { useAction } from '@/lib/use-action';
import { useSuppliers } from '@/components/inventory/item-form';
import { Alert, Badge, Button, Card, DataTable, EmptyState, ErrorState, Field, Input, Modal, PageHeader, Spinner } from '@/components/ui';

function SupplierForm({ existing, onClose }: { existing?: Supplier; onClose: () => void }) {
  const qc = useQueryClient();
  const [v, setV] = useState({ name: existing?.name ?? '', contact: existing?.contact ?? '', phone: existing?.phone ?? '', email: existing?.email ?? '', address: existing?.address ?? '', isActive: existing?.isActive ?? true });
  const act = useAction();
  const save = async () => {
    const r = await act.run('save', () => (existing ? api.patch(`/suppliers/${existing.id}`, v) : api.post('/suppliers', v)));
    if (r) { qc.invalidateQueries({ queryKey: ['suppliers'] }); onClose(); }
  };
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value });
  return (
    <Modal open onClose={onClose} title={existing ? 'Edit supplier' : 'New supplier'} footer={<><Button variant="ghost" onClick={onClose}>Close</Button><Button loading={act.busy === 'save'} onClick={save}>Save</Button></>}>
      <div className="space-y-4">
        {act.error && <Alert tone="error">{act.error}</Alert>}
        <Field label="Name" required error={act.fieldErrors.name}>{(id) => <Input id={id} value={v.name} onChange={set('name')} />}</Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Contact person">{(id) => <Input id={id} value={v.contact} onChange={set('contact')} />}</Field>
          <Field label="Phone">{(id) => <Input id={id} value={v.phone} onChange={set('phone')} />}</Field>
          <Field label="Email" error={act.fieldErrors.email}>{(id) => <Input id={id} type="email" value={v.email} onChange={set('email')} />}</Field>
          <Field label="Address">{(id) => <Input id={id} value={v.address} onChange={set('address')} />}</Field>
        </div>
        {existing && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={v.isActive} onChange={(e) => setV({ ...v, isActive: e.target.checked })} /> Active</label>}
      </div>
    </Modal>
  );
}

export default function SuppliersPage() {
  const { can } = useAuth();
  const { data, isLoading, error, refetch } = useSuppliers(true);
  const [form, setForm] = useState<Supplier | 'new' | null>(null);
  const write = can('inventory.write') || can('purchases.manage');
  return (
    <>
      <PageHeader title="Suppliers" back={{ href: '/workshop/inventory', label: 'Inventory' }} actions={write ? <Button onClick={() => setForm('new')}><Plus className="size-4" /> New supplier</Button> : undefined} />
      <Card>
        {isLoading ? <Spinner /> : error || !data ? <ErrorState error={error} retry={refetch} /> : !data.length ? <EmptyState title="No suppliers yet" /> : (
          <DataTable rows={data} onRowClick={write ? (s) => setForm(s) : undefined} columns={[
            { key: 'n', header: 'Supplier', cell: (s) => <span className="font-medium">{s.name}</span> },
            { key: 'c', header: 'Contact', cell: (s) => [s.contact, s.phone].filter(Boolean).join(' · ') || '—' },
            { key: 'e', header: 'Email', hideSm: true, cell: (s) => s.email || '—' },
            { key: 'i', header: 'Items / orders', hideSm: true, cell: (s) => `${s._count?.items ?? 0} / ${s._count?.purchases ?? 0}` },
            { key: 'a', header: '', cell: (s) => (s.isActive ? null : <Badge>Inactive</Badge>) },
          ]} />
        )}
      </Card>
      {form && <SupplierForm existing={form === 'new' ? undefined : form} onClose={() => setForm(null)} />}
    </>
  );
}
