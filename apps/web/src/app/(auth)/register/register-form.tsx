'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { registerSchema, type RegisterInput } from '@ctf/shared';
import { api } from '@/lib/api';
import type { Me } from '@/lib/auth';
import { applyServerErrors } from '@/lib/forms';
import { safeNext } from '@/lib/safe-next';
import { Alert, Button, Card, Field, Input, Select } from '@/components/ui';

export function RegisterForm() {
  const sp = useSearchParams();
  const router = useRouter();
  const qc = useQueryClient();
  const [error, setErr] = useState<string | null>(null);
  const { data: biz } = useQuery({ queryKey: ['public-business'], queryFn: () => api.get<{ locations: { name: string }[] }>('/public/business') });
  const { register, handleSubmit, setError, watch, formState: { errors, isSubmitting } } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema) as never,
    defaultValues: { customerType: 'INDIVIDUAL', island: '' },
  });
  const type = watch('customerType');

  const onSubmit = handleSubmit(async (v) => {
    setErr(null);
    try {
      await api.post('/auth/register', v);
      qc.setQueryData(['me'], await api.get<Me>('/auth/me'));
      const next = safeNext(sp.get('next'));
      router.replace(next?.startsWith('/portal') ? next : '/portal?welcome=1');
    } catch (e) {
      setErr(applyServerErrors(e, setError));
    }
  });

  return (
    <Card className="w-full max-w-xl p-6 sm:p-8">
      <h1 className="text-2xl font-bold">Create your account</h1>
      <p className="mt-1 text-sm text-slate-500">Register once and manage all your equipment and repairs online.</p>
      <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
        {error && <Alert tone="error">{error}</Alert>}
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-slate-700">I am registering as</legend>
          <div className="grid grid-cols-2 gap-2">
            {(['INDIVIDUAL', 'COMPANY'] as const).map((t) => (
              <label key={t} className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 p-3 text-sm has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
                <input type="radio" value={t} {...register('customerType')} className="accent-brand-600" /> {t === 'INDIVIDUAL' ? 'An individual' : 'A company'}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label={type === 'COMPANY' ? 'Contact person name' : 'Full name'} required error={errors.name?.message}>{(id) => <Input id={id} autoComplete="name" {...register('name')} />}</Field>
        {type === 'COMPANY' && <Field label="Company name" error={errors.companyName?.message}>{(id) => <Input id={id} autoComplete="organization" {...register('companyName')} />}</Field>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Mobile number" required error={errors.mobile?.message} hint="We use this for appointment updates">{(id) => <Input id={id} type="tel" inputMode="tel" autoComplete="tel" placeholder="7XXXXXX" {...register('mobile')} />}</Field>
          <Field label="Email" required error={errors.email?.message}>{(id) => <Input id={id} type="email" autoComplete="email" {...register('email')} />}</Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Island / location" required error={errors.island?.message}>
            {(id) => (
              <Select id={id} {...register('island')}>
                <option value="">Select…</option>
                {(biz?.locations ?? []).map((l) => <option key={l.name} value={l.name}>{l.name}</option>)}
              </Select>
            )}
          </Field>
          <Field label="Address" error={errors.address?.message} hint="House / building, street">{(id) => <Input id={id} autoComplete="street-address" {...register('address')} />}</Field>
        </div>
        <Field label="Password" required error={errors.password?.message} hint="At least 8 characters with a letter and a number">{(id) => <Input id={id} type="password" autoComplete="new-password" {...register('password')} />}</Field>
        <Button type="submit" variant="accent" size="lg" className="w-full" loading={isSubmitting}>Create account</Button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-600">
        Already registered? <Link href={`/login${sp.get('next') ? `?next=${encodeURIComponent(sp.get('next')!)}` : ''}`} className="font-semibold text-brand-700">Log in</Link>
      </p>
    </Card>
  );
}
