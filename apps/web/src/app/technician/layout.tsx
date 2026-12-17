'use client';

import { CalendarDays, ClipboardList, LayoutDashboard } from 'lucide-react';
import { Suspense } from 'react';
import { AppShell, type NavItem } from '@/components/layout/app-shell';
import { Spinner } from '@/components/ui';
import { RequireAuth, useAuth } from '@/lib/auth';

const NAV: NavItem[] = [
  { href: '/technician', label: 'My jobs', icon: ClipboardList, exact: true },
  { href: '/technician/schedule', label: 'My schedule', icon: CalendarDays },
];

function Shell({ children }: { children: React.ReactNode }) {
  const { can } = useAuth();
  const nav = can('dashboard.view') ? [...NAV, { href: '/workshop', label: 'Workshop', icon: LayoutDashboard }] : NAV;
  return <AppShell nav={nav} mobileTabs={nav} title="Technician" accountHref="/technician/account">{children}</AppShell>;
}

export default function TechnicianLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<Spinner className="min-h-screen" />}>
      <RequireAuth kind="STAFF" technician>
        <Shell>{children}</Shell>
      </RequireAuth>
    </Suspense>
  );
}
