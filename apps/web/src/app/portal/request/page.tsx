import { Suspense } from 'react';
import { Spinner } from '@/components/ui';
import { RequestWizard } from './request-wizard';

export default function RequestServicePage() {
  return (
    <Suspense fallback={<Spinner />}>
      <RequestWizard />
    </Suspense>
  );
}
