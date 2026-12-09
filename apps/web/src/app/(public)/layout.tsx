import Link from 'next/link';
import { Suspense } from 'react';
import { Logo } from '@/components/logo';
import { SiteFooter } from '@/components/public/site-footer';
import { SiteHeader } from '@/components/public/site-header';

function HeaderShell() {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/90">
      <div className="mx-auto flex h-16 max-w-7xl items-center px-4 sm:px-6">
        <Link href="/" aria-label="CALL TO FIX home"><Logo /></Link>
      </div>
    </header>
  );
}

export default function PublicLayout({ children }: LayoutProps<'/'>) {
  return (
    <>
      <Suspense fallback={<HeaderShell />}>
        <SiteHeader />
      </Suspense>
      <main className="flex-1">{children}</main>
      <Suspense fallback={<div className="h-64 bg-brand-950" />}>
        <SiteFooter />
      </Suspense>
    </>
  );
}
