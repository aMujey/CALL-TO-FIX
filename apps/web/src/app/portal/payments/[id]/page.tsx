'use client';

import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { api } from '@/lib/api';
import type { Receipt } from '@/lib/billing-types';
import { ReceiptDocument } from '@/components/billing/invoice-view';
import { Button, ErrorState, PageHeader, Spinner } from '@/components/ui';

export default function MyReceiptPage() {
  const { id } = useParams<{ id: string }>();
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['my-receipt', id], queryFn: () => api.get<Receipt>(`/portal/payments/${id}`) });
  if (isLoading) return <Spinner />;
  if (error || !data) return <ErrorState error={error} retry={refetch} />;
  return (
    <>
      <PageHeader title={`Receipt ${data.receiptNumber}`} back={{ href: `/portal/invoices/${data.invoice.id}`, label: 'Invoice' }} actions={<Button variant="secondary" onClick={() => window.print()}><Printer className="size-4" /> Print / save PDF</Button>} />
      <ReceiptDocument r={data} />
    </>
  );
}
