'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { homeFor, type Me } from '@/lib/auth';
import { applyServerErrors } from '@/lib/forms';
import { safeNext } from '@/lib/safe-next';
import { Alert, Button, Card, Field, Input } from '@/components/ui';

type F = { identifier: string; password: string };

export function LoginForm() {
  const sp = useSearchParams();
  const router = useRouter();
  const qc = useQueryClient();
  const staff = sp.get('staff') === '1';
  const reset = sp.get('reset') === '1';
  const [error, setErr] = useState<string | null>(null);
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<F>();

  const onSubmit = handleSubmit(async (v) => {
    setErr(null);
    try {
      await api.post('/auth/login', v);
      const me = await api.get<Me>('/auth/me');
      qc.setQueryData(['me'], me);
      const next = safeNext(sp.get('next'));
      const home = homeFor(me);
      router.replace(next && next.startsWith(home) ? next : next && me.kind === 'CUSTOMER' && next.startsWith('/portal') ? next : home);
    } catch (e) {
      setErr(applyServerErrors(e, setError));
    }
  });

  return (
    <Card className="w-full max-w-md p-6 sm:p-8">
      <h1 className="text-2xl font-bold">{staff ? 'Staff login' : 'Welcome back'}</h1>
      <p className="mt-1 text-sm text-slate-500">{staff ? 'Workshop, technician and accounts staff.' : 'Log in to book services and track your repairs.'}</p>
      <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
        {reset && <Alert tone="success">Your password has been changed. Please log in.</Alert>}
        {error && <Alert tone="error">{error}</Alert>}
        <Field label="Email or mobile number" error={errors.identifier?.message}>
          {(id) => <Input id={id} autoComplete="username" autoFocus {...register('identifier', { required: 'Enter your email or mobile number' })} />}
        </Field>
        <Field label="Password" error={errors.password?.message}>
          {(id) => <Input id={id} type="password" autoComplete="current-password" {...register('password', { required: 'Enter your password' })} />}
        </Field>
        <div className="flex justify-end">
          <Link href="/forgot-password" className="text-sm font-medium text-brand-700 hover:text-brand-900">Forgot password?</Link>
        </div>
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>Log in</Button>
      </form>
      {!staff && (
        <p className="mt-6 text-center text-sm text-slate-600">
          New to CALL TO FIX?{' '}
          <Link href={`/register${sp.get('next') ? `?next=${encodeURIComponent(sp.get('next')!)}` : ''}`} className="font-semibold text-brand-700">Create an account</Link>
        </p>
      )}
    </Card>
  );
}
