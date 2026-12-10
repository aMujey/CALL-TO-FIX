'use client';

import { useParams, useSearchParams } from 'next/navigation';
import { Suspense, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { api } from '@/lib/api';
import type { Receipt } from '@/lib/billing-types';
import { ReceiptDocument } from '@/components/billing/invoice-view';
import { Button, ErrorState, PageHeader, Spinner } from '@/components/ui';

function ReceiptView() {
  const { id } = useParams<{ id: string }>();
  const sp = useSearchParams();
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['receipt', id], queryFn: () => api.get<Receipt>(`/payments/${id}`) });
  const autoPrint = sp.get('print') === '1';
  useEffect(() => {
    if (autoPrint && data) setTimeout(() => window.print(), 300);
  }, [autoPrint, data]);
  if (isLoading) return <Spinner />;
  if (error || !data) return <ErrorState error={error} retry={refetch} />;
  return (
    <>
      <PageHeader title={`Receipt ${data.receiptNumber}`} back={{ href: `/workshop/invoices/${data.invoice.id}`, label: data.invoice.number ? `Invoice ${data.invoice.number}` : 'Invoice' }}
        actions={<Button variant="secondary" onClick={() => window.print()}><Printer className="size-4" /> Print</Button>} />
      <ReceiptDocument r={data} />
    </>
  );
}

export default function ReceiptPage() {
  return <Suspense fallback={<Spinner />}><ReceiptView /></Suspense>;
}
