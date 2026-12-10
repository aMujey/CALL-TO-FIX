'use client';

import { CalendarDays, ClipboardList, Gauge, Hammer, History, PlusCircle, Receipt, ShieldCheck, User, Wrench } from 'lucide-react';
import { AppShell, type NavItem } from '@/components/layout/app-shell';
import { Suspense } from 'react';
import { Spinner } from '@/components/ui';
import { RequireAuth } from '@/lib/auth';

const NAV: NavItem[] = [
  { href: '/portal', label: 'Dashboard', icon: Gauge, exact: true },
  { href: '/portal/equipment', label: 'My Equipment', icon: Wrench },
  { href: '/portal/request', label: 'Request Service', icon: PlusCircle },
  { href: '/portal/requests', label: 'My Bookings', icon: CalendarDays },
  { href: '/portal/jobs', label: 'My Repairs', icon: Hammer },
  { href: '/portal/invoices', label: 'Invoices', icon: Receipt },
  { href: '/portal/warranties', label: 'Warranty & Maintenance', icon: ShieldCheck },
  { href: '/portal/history', label: 'Service History', icon: History },
  { href: '/portal/profile', label: 'My Profile', icon: User },
];
const TABS: NavItem[] = [
  { href: '/portal', label: 'Home', icon: Gauge, exact: true },
  { href: '/portal/equipment', label: 'Equipment', icon: Wrench },
  { href: '/portal/request', label: 'Request', icon: PlusCircle },
  { href: '/portal/requests', label: 'Bookings', icon: ClipboardList },
  { href: '/portal/jobs', label: 'Repairs', icon: Hammer },
];

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<Spinner className="min-h-screen" />}>
      <RequireAuth kind="CUSTOMER">
        <AppShell nav={NAV} mobileTabs={TABS} title="Customer portal">
          {children}
        </AppShell>
      </RequireAuth>
    </Suspense>
  );
}
