import Link from 'next/link';
import { Logo } from '@/components/logo';

export default function AuthLayout({ children }: LayoutProps<'/'>) {
  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-b from-brand-50 to-slate-50">
      <header className="px-4 py-5 sm:px-6">
        <Link href="/" aria-label="Back to home"><Logo /></Link>
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pb-16 pt-4 sm:pt-10">{children}</main>
    </div>
  );
}
