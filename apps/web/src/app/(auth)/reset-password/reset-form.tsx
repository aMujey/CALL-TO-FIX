'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { api } from '@/lib/api';
import { applyServerErrors } from '@/lib/forms';
import { Alert, Button, Card, Field, Input } from '@/components/ui';

export function ResetForm() {
  const sp = useSearchParams();
  const router = useRouter();
  const [error, setErr] = useState<string | null>(null);
  const { register, handleSubmit, setError, watch, formState: { errors, isSubmitting } } = useForm<{ password: string; confirm: string }>();
  const token = sp.get('token') ?? '';
  const onSubmit = handleSubmit(async (v) => {
    setErr(null);
    try {
      await api.post('/auth/reset-password', { token, password: v.password });
      router.replace('/login?reset=1');
    } catch (e) {
      setErr(applyServerErrors(e, setError));
    }
  });
  return (
    <Card className="w-full max-w-md p-6 sm:p-8">
      <h1 className="text-2xl font-bold">Choose a new password</h1>
      {!token ? (
        <Alert tone="error" className="mt-6">This link is incomplete. Please request a new reset link.</Alert>
      ) : (
        <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
          {error && <Alert tone="error">{error}</Alert>}
          <Field label="New password" error={errors.password?.message} hint="At least 8 characters with a letter and a number">{(id) => <Input id={id} type="password" autoComplete="new-password" {...register('password', { required: 'Enter a password' })} />}</Field>
          <Field label="Confirm password" error={errors.confirm?.message}>{(id) => <Input id={id} type="password" autoComplete="new-password" {...register('confirm', { validate: (v) => v === watch('password') || 'Passwords do not match' })} />}</Field>
          <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>Save password</Button>
        </form>
      )}
    </Card>
  );
}
