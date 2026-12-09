'use client';

import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil } from 'lucide-react';
import { api } from '@/lib/api';
import type { EquipmentDetail } from '@/lib/types';
import { EquipmentForm } from '@/components/equipment/equipment-form';
import { EquipmentProfile } from '@/components/equipment/equipment-profile';
import { Button, ErrorState, Modal, PageHeader, Spinner } from '@/components/ui';

export default function EquipmentPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const router = useRouter();
  const [edit, setEdit] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['equipment', id], queryFn: () => api.get<EquipmentDetail>(`/equipment/${id}`) });
  if (isLoading) return <Spinner />;
  if (error || !data) return <ErrorState error={error} retry={refetch} />;
  return (
    <>
      <PageHeader title="" back={{ href: '/portal/equipment', label: 'My Equipment' }} />
      <EquipmentProfile
        eq={data}
        requestHref={`/portal/request?equipment=${data.id}`}
        requestLinkBase="/portal/requests"
        actions={data.isActive && <Button variant="secondary" size="sm" className="h-9" onClick={() => setEdit(true)}><Pencil className="size-4" /> Edit</Button>}
      />
      <Modal open={edit} onClose={() => setEdit(false)} title="Edit equipment" size="lg" footer={<Button variant="ghost" className="mr-auto text-red-600" loading={archiving} onClick={async () => {
        if (!confirmArchive) return setConfirmArchive(true);
        setArchiving(true);
        try { await api.del(`/equipment/${data.id}`); qc.invalidateQueries({ queryKey: ['my-equipment'] }); router.replace('/portal/equipment'); } finally { setArchiving(false); }
      }}>{confirmArchive ? 'Click again to confirm removal' : 'Remove from my list'}</Button>}>
        <EquipmentForm existing={data} onSaved={(e) => { qc.setQueryData(['equipment', id], e); setEdit(false); }} />
      </Modal>
    </>
  );
}
