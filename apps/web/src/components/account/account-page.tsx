'use client';

import { Card, CardHeader, PageHeader } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { ChangePasswordCard } from './change-password-card';

/** "My account" for staff and technicians: who is logged in, and a password change. */
export function AccountPage() {
  const { me } = useAuth();
  return (
    <>
      <PageHeader title="My account" />
      <div className="grid items-start gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Logged in as" />
          <dl className="grid gap-3 p-5 text-sm sm:grid-cols-2">
            <div><dt className="text-slate-500">Name</dt><dd className="font-medium text-slate-900">{me.name}</dd></div>
            <div><dt className="text-slate-500">Email</dt><dd className="font-medium text-slate-900">{me.email}</dd></div>
          </dl>
        </Card>
        <ChangePasswordCard />
      </div>
    </>
  );
}
