'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, type Page } from '@/lib/api';
import { equipmentName, METHOD_LABELS } from '@/lib/format';
import type { CatalogueCategory, EquipmentDetail, EquipmentSummary } from '@/lib/types';
import { useAction } from '@/lib/use-action';
import { CustomerPicker, type CustomerRow } from '@/components/workshop/customer-picker';
import { EquipmentForm } from '@/components/equipment/equipment-form';
import { Alert, Button, Card, CardHeader, Field, Input, Modal, PageHeader, Select, Textarea } from '@/components/ui';

export default function NewWorkshopRequest() {
  const router = useRouter();
  const [customer, setCustomer] = useState<CustomerRow | null>(null);
  const [equipmentId, setEquipmentId] = useState('');
  const [addEq, setAddEq] = useState(false);
  const [f, setF] = useState({ serviceId: '', serviceMethod: 'WORKSHOP', serviceLocation: '', problemDescription: '', comments: '', preferredDate: '', preferredTime: '', source: 'PHONE', priority: 'NORMAL' });
  const act = useAction();
  const eqQ = useQuery({ queryKey: ['cust-equipment', customer?.id], enabled: !!customer, queryFn: () => api.get<Page<EquipmentSummary>>('/equipment', { customerId: customer!.id, pageSize: 100 }) });
  const catQ = useQuery({ queryKey: ['catalogue'], queryFn: () => api.get<CatalogueCategory[]>('/public/catalogue'), staleTime: 300_000 });
  const equipment = eqQ.data?.items.find((e) => e.id === equipmentId);
  const services = useMemo(() => (catQ.data ?? []).filter((c) => !equipment || !c.equipmentCategoryId || c.equipmentCategoryId === equipment.category.id).flatMap((c) => c.services.map((s) => ({ ...s, cat: c.name }))), [catQ.data, equipment]);
  const service = services.find((s) => s.id === f.serviceId);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  const submit = async () => {
    if (!customer) return;
    const r = await act.run('save', () => api.post<{ id: string }>('/workshop/service-requests', {
      ...f, customerId: customer.id, equipmentId, preferredDate: f.preferredDate || undefined, preferredTime: f.preferredTime || undefined,
    }));
    if (r) router.push(`/workshop/requests/${r.id}`);
  };

  return (
    <>
      <PageHeader title="New service request" description="Record a phone, WhatsApp or walk-in request" back={{ href: '/workshop/requests', label: 'Service requests' }} />
      {act.error && <Alert tone="error" className="mb-4">{act.error}</Alert>}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="1. Customer and equipment" />
          <div className="space-y-4 p-5">
            <CustomerPicker value={customer} onChange={(c) => { setCustomer(c); setEquipmentId(''); }} />
            {customer && (
              <Field label="Equipment" required error={act.fieldErrors.equipmentId}>
                {(id) => (
                  <div className="flex gap-2">
                    <Select id={id} value={equipmentId} onChange={(e) => setEquipmentId(e.target.value)}>
                      <option value="">Select equipment…</option>
                      {eqQ.data?.items.map((e) => <option key={e.id} value={e.id}>{equipmentName(e)} · {e.code}{e.serialNumber ? ` · ${e.serialNumber}` : ''}</option>)}
                    </Select>
                    <Button variant="secondary" onClick={() => setAddEq(true)}>Add</Button>
                  </div>
                )}
              </Field>
            )}
          </div>
        </Card>
        <Card>
          <CardHeader title="2. Service" />
          <div className="space-y-4 p-5">
            <Field label="Service" required error={act.fieldErrors.serviceId}>
              {(id) => (
                <Select id={id} value={f.serviceId} onChange={set('serviceId')}>
                  <option value="">Select a service…</option>
                  {services.map((s) => <option key={s.id} value={s.id}>{s.cat} · {s.name}{s.bookingSuspended ? ' (suspended)' : ''}</option>)}
                </Select>
              )}
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Service method" required error={act.fieldErrors.serviceMethod}>
                {(id) => <Select id={id} value={f.serviceMethod} onChange={set('serviceMethod')}>{(service?.serviceMethods ?? ['WORKSHOP', 'ON_SITE', 'PICKUP_DELIVERY']).map((m) => <option key={m} value={m}>{METHOD_LABELS[m]}</option>)}</Select>}
              </Field>
              <Field label="Received via">{(id) => <Select id={id} value={f.source} onChange={set('source')}><option value="PHONE">Phone</option><option value="WALK_IN">Walk-in</option><option value="WHATSAPP">WhatsApp</option><option value="EMAIL">Email</option></Select>}</Field>
              <Field label="Priority">{(id) => <Select id={id} value={f.priority} onChange={set('priority')}><option value="LOW">Low</option><option value="NORMAL">Normal</option><option value="HIGH">High</option><option value="EMERGENCY">Emergency</option></Select>}</Field>
              {f.serviceMethod !== 'WORKSHOP' && <Field label="Service address" required error={act.fieldErrors.serviceLocation}>{(id) => <Input id={id} value={f.serviceLocation} onChange={set('serviceLocation')} />}</Field>}
              <Field label="Preferred date" error={act.fieldErrors.preferredDate}>{(id) => <Input id={id} type="date" value={f.preferredDate} onChange={set('preferredDate')} />}</Field>
              <Field label="Preferred time">{(id) => <Input id={id} type="time" value={f.preferredTime} onChange={set('preferredTime')} />}</Field>
            </div>
            <Field label="Problem description" required error={act.fieldErrors.problemDescription}>{(id) => <Textarea id={id} rows={4} value={f.problemDescription} onChange={set('problemDescription')} />}</Field>
            <Field label="Comments">{(id) => <Textarea id={id} rows={2} value={f.comments} onChange={set('comments')} />}</Field>
            <p className="text-xs text-slate-500">After saving you can propose or confirm an appointment, or receive the equipment straight away.</p>
            <Button className="w-full" loading={act.busy === 'save'} disabled={!customer || !equipmentId || !f.serviceId} onClick={submit}>Create request</Button>
          </div>
        </Card>
      </div>
      <Modal open={addEq} onClose={() => setAddEq(false)} title="Add equipment" size="lg">
        {customer && <EquipmentForm customerId={customer.id} onSaved={(e: EquipmentDetail) => { setAddEq(false); eqQ.refetch().then(() => setEquipmentId(e.id)); }} />}
      </Modal>
    </>
  );
}
