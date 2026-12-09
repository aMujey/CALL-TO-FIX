'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, type Page } from '@/lib/api';
import { equipmentName } from '@/lib/format';
import type { CatalogueCategory, EquipmentDetail, EquipmentSummary } from '@/lib/types';
import { CustomerPicker, type CustomerRow } from '@/components/workshop/customer-picker';
import { ReceiveModal } from '@/components/workshop/receive-modal';
import { EquipmentForm } from '@/components/equipment/equipment-form';
import { useTechnicians } from '@/components/workshop/schedule-modal';
import { Button, Card, CardHeader, Field, Modal, PageHeader, Select, Textarea } from '@/components/ui';

export default function NewJobPage() {
  const router = useRouter();
  const [customer, setCustomer] = useState<CustomerRow | null>(null);
  const [equipmentId, setEquipmentId] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [complaint, setComplaint] = useState('');
  const [tech, setTech] = useState('');
  const [addEq, setAddEq] = useState(false);
  const [receive, setReceive] = useState(false);
  const { data: techs } = useTechnicians();
  const eqQ = useQuery({ queryKey: ['cust-equipment', customer?.id], enabled: !!customer, queryFn: () => api.get<Page<EquipmentSummary>>('/equipment', { customerId: customer!.id, pageSize: 100 }) });
  const catQ = useQuery({ queryKey: ['catalogue'], queryFn: () => api.get<CatalogueCategory[]>('/public/catalogue'), staleTime: 300_000 });
  const equipment = eqQ.data?.items.find((e) => e.id === equipmentId);
  const services = useMemo(() => (catQ.data ?? []).filter((c) => !equipment || !c.equipmentCategoryId || c.equipmentCategoryId === equipment.category.id).flatMap((c) => c.services.map((s) => ({ ...s, cat: c.name }))), [catQ.data, equipment]);

  return (
    <>
      <PageHeader title="Walk-in job card" description="For equipment brought to the workshop without a booking" back={{ href: '/workshop/jobs', label: 'Job cards' }} />
      <Card className="max-w-2xl">
        <CardHeader title="Customer, equipment and service" />
        <div className="space-y-4 p-5">
          <CustomerPicker value={customer} onChange={(c) => { setCustomer(c); setEquipmentId(''); }} />
          {customer && (
            <Field label="Equipment" required>{(id) => (
              <div className="flex gap-2">
                <Select id={id} value={equipmentId} onChange={(e) => setEquipmentId(e.target.value)}>
                  <option value="">Select equipment…</option>
                  {eqQ.data?.items.map((e) => <option key={e.id} value={e.id}>{equipmentName(e)} · {e.code}</option>)}
                </Select>
                <Button variant="secondary" onClick={() => setAddEq(true)}>Add</Button>
              </div>
            )}</Field>
          )}
          <Field label="Service" required>{(id) => <Select id={id} value={serviceId} onChange={(e) => setServiceId(e.target.value)}><option value="">Select a service…</option>{services.map((s) => <option key={s.id} value={s.id}>{s.cat} · {s.name}</option>)}</Select>}</Field>
          <Field label="Customer complaint">{(id) => <Textarea id={id} rows={3} value={complaint} onChange={(e) => setComplaint(e.target.value)} />}</Field>
          <Field label="Assign technician">{(id) => <Select id={id} value={tech} onChange={(e) => setTech(e.target.value)}><option value="">Assign later</option>{techs?.filter((t) => t.isActive).map((t) => <option key={t.id} value={t.id}>{t.displayName}</option>)}</Select>}</Field>
          <Button className="w-full" disabled={!customer || !equipmentId || !serviceId} onClick={() => setReceive(true)}>Continue to receiving</Button>
        </div>
      </Card>
      <Modal open={addEq} onClose={() => setAddEq(false)} title="Add equipment" size="lg">
        {customer && <EquipmentForm customerId={customer.id} onSaved={(e: EquipmentDetail) => { setAddEq(false); eqQ.refetch().then(() => setEquipmentId(e.id)); }} />}
      </Modal>
      <ReceiveModal open={receive} onClose={() => setReceive(false)} meterType={equipment?.category.meterType ?? null}
        onSubmit={async (v) => { const j = await api.post<{ id: string }>('/jobs', { customerId: customer!.id, equipmentId, serviceId, customerComplaint: complaint, technicianIds: tech ? [tech] : [], ...v }); router.push(`/workshop/jobs/${j.id}`); return j; }} />
    </>
  );
}
