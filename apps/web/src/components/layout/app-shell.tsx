'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, KeyRound, LogOut, Menu, X, type LucideIcon } from 'lucide-react';
import { Logo } from '@/components/logo';
import { useAuth } from '@/lib/auth';
import { api } from '@/lib/api';
import { cn, dateTime } from '@/lib/format';

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Exact match for the active state (used for section roots). */
  exact?: boolean;
}

interface NotificationList {
  items: { id: string; subject: string; body: string; link: string | null; readAt: string | null; createdAt: string }[];
  unread: number;
}

function NotificationBell() {
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api.get<NotificationList>('/notifications', { pageSize: 10 }),
    refetchInterval: 60_000,
  });
  const markAll = async () => {
    await api.post('/notifications/read', { ids: 'all' });
    qc.invalidateQueries({ queryKey: ['notifications'] });
  };
  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100" aria-label={`Notifications${data?.unread ? `, ${data.unread} unread` : ''}`}>
        <Bell className="size-5" />
        {!!data?.unread && (
          <span className="absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-accent-500 px-1 text-[10px] font-bold text-white">{data.unread > 9 ? '9+' : data.unread}</span>
        )}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-50 mt-2 w-[min(92vw,22rem)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <span className="text-sm font-semibold">Notifications</span>
              {!!data?.unread && (
                <button onClick={markAll} className="text-xs font-semibold text-brand-700">
                  Mark all read
                </button>
              )}
            </div>
            <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
              {!data?.items.length && <li className="px-4 py-8 text-center text-sm text-slate-500">No notifications yet</li>}
              {data?.items.map((n) => (
                <li key={n.id} className={cn('px-4 py-3', !n.readAt && 'bg-brand-50/50')}>
                  {n.link ? (
                    <Link href={n.link} onClick={() => setOpen(false)} className="block">
                      <div className="text-sm font-medium text-slate-900">{n.subject}</div>
                      <div className="mt-0.5 line-clamp-2 text-xs text-slate-600">{n.body}</div>
                    </Link>
                  ) : (
                    <>
                      <div className="text-sm font-medium text-slate-900">{n.subject}</div>
                      <div className="mt-0.5 line-clamp-2 text-xs text-slate-600">{n.body}</div>
                    </>
                  )}
                  <div className="mt-1 text-[11px] text-slate-400">{dateTime(n.createdAt)}</div>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}

export function AppShell({ nav, title, children, mobileTabs, wide, accountHref }: { nav: NavItem[]; title: string; children: ReactNode; mobileTabs?: NavItem[]; wide?: boolean; accountHref?: string }) {
  const path = usePathname();
  const { me, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const isActive = (n: NavItem) => (n.exact ? path === n.href : path === n.href || path.startsWith(`${n.href}/`));

  const links = (
    <nav className="flex flex-col gap-0.5 p-3" aria-label={title}>
      {nav.map((n) => (
        <Link
          key={n.href}
          href={n.href}
          onClick={() => setOpen(false)}
          className={cn('flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium', isActive(n) ? 'bg-brand-50 text-brand-800' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900')}
        >
          <n.icon className="size-4.5 shrink-0" aria-hidden />
          {n.label}
        </Link>
      ))}
    </nav>
  );

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-16 items-center border-b border-slate-100 px-5">
          <Link href="/"><Logo /></Link>
        </div>
        <div className="px-5 pt-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{title}</div>
        <div className="flex-1 overflow-y-auto">{links}</div>
        <div className="border-t border-slate-100 p-3">
          <div className="px-3 pb-2 text-sm">
            <div className="truncate font-medium text-slate-900">{me.name}</div>
            <div className="truncate text-xs text-slate-500">{me.email}</div>
          </div>
          {accountHref && (
            <Link href={accountHref} onClick={() => setOpen(false)} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">
              <KeyRound className="size-4.5" /> My account
            </Link>
          )}
          <button onClick={logout} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">
            <LogOut className="size-4.5" /> Log out
          </button>
        </div>
      </aside>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 flex-col bg-white shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-slate-100 px-4">
              <Logo />
              <button onClick={() => setOpen(false)} aria-label="Close menu" className="p-2"><X className="size-5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto">{links}</div>
            <div className="border-t border-slate-100 p-3">
              {accountHref && (
            <Link href={accountHref} onClick={() => setOpen(false)} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">
              <KeyRound className="size-4.5" /> My account
            </Link>
          )}
          <button onClick={logout} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">
                <LogOut className="size-4.5" /> Log out
              </button>
            </div>
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-2">
            <button className="rounded-lg p-2 text-slate-700 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
              <Menu className="size-5" />
            </button>
            <span className="text-sm font-semibold text-slate-700 lg:hidden">{title}</span>
          </div>
          <div className="flex items-center gap-2">
            <NotificationBell />
            <div className="hidden size-9 place-items-center rounded-full bg-brand-700 text-sm font-bold text-white sm:grid" aria-hidden>
              {me.name.slice(0, 1).toUpperCase()}
            </div>
          </div>
        </header>
        <main className={cn('flex-1 px-4 py-6 sm:px-6 lg:px-8', mobileTabs && 'pb-24 lg:pb-6')}>
          <div className={cn('mx-auto', wide ? 'max-w-[90rem]' : 'max-w-6xl')}>{children}</div>
        </main>
        {mobileTabs && (
          <nav className="fixed inset-x-0 bottom-0 z-30 grid border-t border-slate-200 bg-white lg:hidden" style={{ gridTemplateColumns: `repeat(${mobileTabs.length}, minmax(0, 1fr))` }} aria-label="Quick navigation">
            {mobileTabs.map((n) => (
              <Link key={n.href} href={n.href} className={cn('flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium', isActive(n) ? 'text-brand-700' : 'text-slate-500')}>
                <n.icon className="size-5" aria-hidden />
                {n.label}
              </Link>
            ))}
          </nav>
        )}
      </div>
    </div>
  );
}
