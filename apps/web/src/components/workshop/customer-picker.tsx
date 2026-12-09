'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, UserPlus } from 'lucide-react';
import { api, type Page } from '@/lib/api';
import { useAction } from '@/lib/use-action';
import { Alert, Button, Field, Input, Modal, Select } from '@/components/ui';

export interface CustomerRow { id: string; code: string; name: string; mobile: string; email: string | null; island: string; customerType?: string; companyName?: string | null; _count?: { equipment: number; serviceRequests: number; jobCards: number } }

export function CustomerForm({ open, onClose, onSaved, existing }: { open: boolean; onClose: () => void; onSaved: (c: CustomerRow) => void; existing?: CustomerRow & { address?: string; notes?: string | null } }) {
  const [v, setV] = useState({ name: existing?.name ?? '', mobile: existing?.mobile ?? '', email: existing?.email ?? '', island: existing?.island ?? '', address: existing?.address ?? '', customerType: existing?.customerType ?? 'INDIVIDUAL', companyName: existing?.companyName ?? '', notes: existing?.notes ?? '' });
  const { busy, error, fieldErrors, run } = useAction();
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value });
  const save = async () => {
    const body = { ...v, companyName: v.customerType === 'COMPANY' ? v.companyName : null };
    const c = await run('save', () => (existing ? api.patch<CustomerRow>(`/customers/${existing.id}`, body) : api.post<CustomerRow>('/customers', body)));
    if (c) { onSaved(c); onClose(); }
  };
  return (
    <Modal open={open} onClose={onClose} title={existing ? 'Edit customer' : 'New customer'} footer={<><Button variant="ghost" onClick={onClose}>Close</Button><Button loading={busy === 'save'} onClick={save}>{existing ? 'Save' : 'Create customer'}</Button></>}>
      <div className="space-y-4">
        {error && <Alert tone="error">{error}</Alert>}
        <Field label="Full name" required error={fieldErrors.name}>{(id) => <Input id={id} value={v.name} onChange={set('name')} />}</Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Mobile" required error={fieldErrors.mobile}>{(id) => <Input id={id} inputMode="tel" value={v.mobile} onChange={set('mobile')} placeholder="7XXXXXX" />}</Field>
          <Field label="Email" error={fieldErrors.email}>{(id) => <Input id={id} type="email" value={v.email} onChange={set('email')} />}</Field>
          <Field label="Island / city" error={fieldErrors.island}>{(id) => <Input id={id} value={v.island} onChange={set('island')} />}</Field>
          <Field label="Customer type">{(id) => <Select id={id} value={v.customerType} onChange={set('customerType')}><option value="INDIVIDUAL">Individual</option><option value="COMPANY">Company</option></Select>}</Field>
        </div>
        {v.customerType === 'COMPANY' && <Field label="Company name" error={fieldErrors.companyName}>{(id) => <Input id={id} value={v.companyName ?? ''} onChange={set('companyName')} />}</Field>}
        <Field label="Address" error={fieldErrors.address}>{(id) => <Input id={id} value={v.address} onChange={set('address')} />}</Field>
        <Field label="Internal notes">{(id) => <Input id={id} value={v.notes ?? ''} onChange={set('notes')} />}</Field>
      </div>
    </Modal>
  );
}

/** Search existing customers by name, mobile or code, or create one on the spot. */
export function CustomerPicker({ value, onChange }: { value: CustomerRow | null; onChange: (c: CustomerRow | null) => void }) {
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  const { data } = useQuery({ queryKey: ['customer-search', q], enabled: q.trim().length >= 2, queryFn: () => api.get<Page<CustomerRow>>('/customers', { q, pageSize: 8 }) });
  if (value) {
    return (
      <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
        <div><div className="font-medium">{value.name}</div><div className="text-xs text-slate-500">{value.code} · {value.mobile}</div></div>
        <Button size="sm" variant="ghost" onClick={() => onChange(null)}>Change</Button>
      </div>
    );
  }
  return (
    <div>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <Input className="pl-9" placeholder="Search name, mobile or customer ID" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search customers" />
        </div>
        <Button variant="secondary" onClick={() => setCreating(true)}><UserPlus className="size-4" /> New</Button>
      </div>
      {q.trim().length >= 2 && (
        <ul className="mt-2 divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200">
          {!data?.items.length && <li className="px-4 py-3 text-sm text-slate-500">No customers found.</li>}
          {data?.items.map((c) => (
            <li key={c.id}><button type="button" className="w-full px-4 py-2.5 text-left hover:bg-slate-50" onClick={() => onChange(c)}>
              <div className="text-sm font-medium">{c.name}</div><div className="text-xs text-slate-500">{c.code} · {c.mobile} · {c.island}</div>
            </button></li>
          ))}
        </ul>
      )}
      {creating && <CustomerForm open onClose={() => setCreating(false)} onSaved={onChange} />}
    </div>
  );
}
