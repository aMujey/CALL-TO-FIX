'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { EquipmentDetail } from '@/lib/types';
import { EquipmentForm } from '@/components/equipment/equipment-form';
import { EquipmentProfile } from '@/components/equipment/equipment-profile';
import { Button, ErrorState, Modal, PageHeader, Spinner } from '@/components/ui';

export default function WorkshopEquipmentPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const { can } = useAuth();
  const [edit, setEdit] = useState(false);
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['equipment', id], queryFn: () => api.get<EquipmentDetail>(`/equipment/${id}`) });
  if (isLoading) return <Spinner />;
  if (error || !data) return <ErrorState error={error} retry={refetch} />;
  return (
    <>
      <PageHeader title="" back={{ href: `/workshop/customers/${data.customer.id}`, label: data.customer.name }} />
      <EquipmentProfile eq={data} requestLinkBase="/workshop/requests" jobLinkBase="/workshop/jobs"
        actions={can('equipment.write') && <Button variant="secondary" size="sm" className="h-9" onClick={() => setEdit(true)}><Pencil className="size-4" /> Edit</Button>} />
      <Modal open={edit} onClose={() => setEdit(false)} title="Edit equipment" size="lg">
        <EquipmentForm existing={data} customerId={data.customer.id} onSaved={(e) => { qc.setQueryData(['equipment', id], e); setEdit(false); }} />
      </Modal>
    </>
  );
}
