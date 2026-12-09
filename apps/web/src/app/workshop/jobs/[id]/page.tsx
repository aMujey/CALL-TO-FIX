'use client';

import { useParams } from 'next/navigation';
import { JobWorkspace } from '@/components/jobs/job-workspace';

export default function WorkshopJobPage() {
  const { id } = useParams<{ id: string }>();
  return <JobWorkspace id={id} variant="workshop" />;
}
