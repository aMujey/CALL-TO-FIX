'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { api } from '@/lib/api';
import { applyServerErrors } from '@/lib/forms';
import { Alert, Button, Card, Field, Input } from '@/components/ui';

export default function ForgotPasswordPage() {
  const [done, setDone] = useState<string | null>(null);
  const [error, setErr] = useState<string | null>(null);
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<{ email: string }>();
  const onSubmit = handleSubmit(async (v) => {
    setErr(null);
    try {
      const r = await api.post<{ message: string }>('/auth/forgot-password', v);
      setDone(r.message);
    } catch (e) {
      setErr(applyServerErrors(e, setError));
    }
  });
  return (
    <Card className="w-full max-w-md p-6 sm:p-8">
      <h1 className="text-2xl font-bold">Reset your password</h1>
      <p className="mt-1 text-sm text-slate-500">Enter the email you registered with and we will send you a reset link.</p>
      {done ? (
        <Alert tone="success" className="mt-6">{done}</Alert>
      ) : (
        <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
          {error && <Alert tone="error">{error}</Alert>}
          <Field label="Email" error={errors.email?.message}>{(id) => <Input id={id} type="email" autoComplete="email" {...register('email', { required: 'Enter your email' })} />}</Field>
          <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>Send reset link</Button>
        </form>
      )}
      <p className="mt-6 text-center text-sm"><Link href="/login" className="font-semibold text-brand-700">Back to login</Link></p>
    </Card>
  );
}
