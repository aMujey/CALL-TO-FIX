'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { CalendarCheck, UserPlus } from 'lucide-react';
import { Card, Spinner } from '@/components/ui';
import { buttonClass } from '@/components/ui/styles';
import { homeFor, useMe } from '@/lib/auth';

/** Booking needs an account (to keep the equipment history). Logged-in customers go straight to the request form. */
export function BookGate() {
  const sp = useSearchParams();
  const router = useRouter();
  const { data: me, isLoading } = useMe();
  const service = sp.get('service');
  const target = `/portal/request${service ? `?service=${encodeURIComponent(service)}` : ''}`;

  useEffect(() => {
    if (me?.kind === 'CUSTOMER') router.replace(target);
    else if (me) router.replace(homeFor(me));
  }, [me, router, target]);

  if (isLoading || me) return <Spinner className="min-h-[50vh]" />;
  const next = encodeURIComponent(target);
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <h1 className="text-center text-3xl font-bold tracking-tight">Book a service</h1>
      <p className="mx-auto mt-2 max-w-xl text-center text-slate-600">Log in or create a free account so we can keep your equipment details and service history in one place.</p>
      <div className="mt-10 grid gap-4 sm:grid-cols-2">
        <Card className="p-6">
          <UserPlus className="size-8 text-accent-500" />
          <h2 className="mt-3 font-semibold">New customer</h2>
          <p className="mt-1 text-sm text-slate-600">Takes about a minute. You will be taken straight to booking.</p>
          <Link href={`/register?next=${next}`} className={buttonClass('accent', 'lg', 'mt-5 w-full')}>Create account</Link>
        </Card>
        <Card className="p-6">
          <CalendarCheck className="size-8 text-brand-600" />
          <h2 className="mt-3 font-semibold">Existing customer</h2>
          <p className="mt-1 text-sm text-slate-600">Log in with your email or mobile number.</p>
          <Link href={`/login?next=${next}`} className={buttonClass('primary', 'lg', 'mt-5 w-full')}>Log in</Link>
        </Card>
      </div>
    </div>
  );
}
