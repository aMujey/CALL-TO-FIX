'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { Logo } from '@/components/logo';
import { buttonClass } from '@/components/ui/styles';
import { homeFor, useMe } from '@/lib/auth';
import { cn } from '@/lib/format';

const NAV = [
  { href: '/', label: 'Home' },
  { href: '/services', label: 'Services' },
  { href: '/about', label: 'About us' },
  { href: '/contact', label: 'Contact' },
];

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const { data: me } = useMe();
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link href="/" aria-label="CALL TO FIX home">
          <Logo />
        </Link>
        <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className={cn('rounded-md px-3 py-2 text-sm font-medium', path === n.href ? 'text-brand-700' : 'text-slate-600 hover:text-slate-900')}>
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="hidden items-center gap-2 md:flex">
          {me ? (
            <Link href={homeFor(me)} className={buttonClass('primary')}>
              My account
            </Link>
          ) : (
            <>
              <Link href="/login" className={buttonClass('ghost')}>
                Log in
              </Link>
              <Link href="/book" className={buttonClass('accent')}>
                Book a service
              </Link>
            </>
          )}
        </div>
        <button className="rounded-md p-2 text-slate-700 md:hidden" onClick={() => setOpen(!open)} aria-label="Open menu" aria-expanded={open}>
          {open ? <X className="size-6" /> : <Menu className="size-6" />}
        </button>
      </div>
      {open && (
        <div className="border-t border-slate-200 bg-white px-4 pb-4 md:hidden">
          <nav className="flex flex-col py-2" aria-label="Mobile">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} onClick={() => setOpen(false)} className="rounded-md px-2 py-3 text-base font-medium text-slate-700">
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="grid grid-cols-2 gap-2">
            {me ? (
              <Link href={homeFor(me)} className={buttonClass('primary', 'lg', 'col-span-2')}>
                My account
              </Link>
            ) : (
              <>
                <Link href="/login" className={buttonClass('secondary', 'lg')}>
                  Log in
                </Link>
                <Link href="/book" className={buttonClass('accent', 'lg')}>
                  Book now
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
