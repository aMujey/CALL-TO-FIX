'use client';

import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { EquipmentForm } from '@/components/equipment/equipment-form';
import { Card, PageHeader } from '@/components/ui';

export default function NewEquipmentPage() {
  const router = useRouter();
  const qc = useQueryClient();
  return (
    <>
      <PageHeader title="Register equipment" back={{ href: '/portal/equipment', label: 'My Equipment' }} />
      <Card className="p-5 sm:p-6">
        <EquipmentForm
          onSaved={(e) => {
            qc.invalidateQueries({ queryKey: ['my-equipment'] });
            qc.invalidateQueries({ queryKey: ['portal-summary'] });
            router.replace(`/portal/equipment/${e.id}?created=1`);
          }}
        />
      </Card>
    </>
  );
}
