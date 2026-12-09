'use client';

import { useForm } from 'react-hook-form';
import { useState } from 'react';
import { api } from '@/lib/api';
import { applyServerErrors } from '@/lib/forms';
import { Alert, Button, Field, Input, Textarea } from '@/components/ui';

type F = { name: string; email: string; phone: string; message: string; website: string };

export function ContactForm() {
  const { register, handleSubmit, setError, reset, formState: { errors, isSubmitting } } = useForm<F>();
  const [status, setStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const onSubmit = handleSubmit(async (v) => {
    setStatus(null);
    try {
      await api.post('/public/contact', v);
      reset();
      setStatus({ ok: true, msg: 'Thank you. We have received your message and will get back to you soon.' });
    } catch (e) {
      setStatus({ ok: false, msg: applyServerErrors(e, setError) });
    }
  });
  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {status && <Alert tone={status.ok ? 'success' : 'error'}>{status.msg}</Alert>}
      <Field label="Your name" required error={errors.name?.message}>{(id) => <Input id={id} autoComplete="name" {...register('name', { required: 'Enter your name' })} />}</Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Phone" error={errors.phone?.message}>{(id) => <Input id={id} type="tel" autoComplete="tel" {...register('phone')} />}</Field>
        <Field label="Email" error={errors.email?.message}>{(id) => <Input id={id} type="email" autoComplete="email" {...register('email')} />}</Field>
      </div>
      <Field label="Message" required error={errors.message?.message}>{(id) => <Textarea id={id} rows={5} {...register('message', { required: 'Enter a message' })} />}</Field>
      <input type="text" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden {...register('website')} />
      <Button type="submit" variant="primary" size="lg" loading={isSubmitting}>Send message</Button>
    </form>
  );
}
