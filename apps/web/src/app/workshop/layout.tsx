'use client';

import { BarChart3, CalendarDays, ClipboardList, FileText, Gauge, Inbox, Settings, ShieldCheck, Users, Wrench } from 'lucide-react';
import { Suspense, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import type { PermissionKey } from '@ctf/shared';
import { AppShell, type NavItem } from '@/components/layout/app-shell';
import { Spinner } from '@/components/ui';
import { RequireAuth, useAuth } from '@/lib/auth';

const NAV: (NavItem & { perm: PermissionKey })[] = [
  { href: '/workshop', label: 'Dashboard', icon: Gauge, exact: true, perm: 'dashboard.view' },
  { href: '/workshop/requests', label: 'Service requests', icon: Inbox, perm: 'requests.read' },
  { href: '/workshop/calendar', label: 'Calendar', icon: CalendarDays, perm: 'appointments.read' },
  { href: '/workshop/jobs', label: 'Job cards', icon: ClipboardList, perm: 'jobs.read' },
  { href: '/workshop/quotations', label: 'Quotations', icon: FileText, perm: 'quotations.read' },
  { href: '/workshop/customers', label: 'Customers', icon: Users, perm: 'customers.read' },
  { href: '/workshop/technicians', label: 'Technicians', icon: Wrench, perm: 'technicians.manage' },
  { href: '/workshop/staff', label: 'Staff & roles', icon: ShieldCheck, perm: 'users.manage' },
  { href: '/workshop/settings', label: 'Settings', icon: Settings, perm: 'settings.manage' },
];
const TAB_KEYS = ['/workshop', '/workshop/requests', '/workshop/calendar', '/workshop/jobs', '/workshop/customers'];

function Shell({ children }: { children: React.ReactNode }) {
  const { can, me } = useAuth();
  const nav = NAV.filter((n) => can(n.perm));
  if (me.technicianId) nav.push({ href: '/technician', label: 'My technician jobs', icon: BarChart3, perm: 'jobs.work' });
  const router = useRouter();
  const onlyTechnician = nav.length <= 1 && !!me.technicianId;
  useEffect(() => {
    if (onlyTechnician) router.replace('/technician');
  }, [onlyTechnician, router]);
  if (onlyTechnician) return <Spinner className="min-h-screen" />;
  const tabs = nav.filter((n) => TAB_KEYS.includes(n.href)).slice(0, 5);
  return (
    <AppShell nav={nav} mobileTabs={tabs.length > 1 ? tabs : undefined} title="Workshop" wide>
      {children}
    </AppShell>
  );
}

export default function WorkshopLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<Spinner className="min-h-screen" />}>
      <RequireAuth kind="STAFF">
        <Shell>{children}</Shell>
      </RequireAuth>
    </Suspense>
  );
}
