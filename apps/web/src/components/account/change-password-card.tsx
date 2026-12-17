'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { api } from '@/lib/api';
import { applyServerErrors } from '@/lib/forms';
import { Alert, Button, Card, CardHeader, Field, Input } from '@/components/ui';

export function ChangePasswordCard({ className }: { className?: string }) {
  const pw = useForm<{ currentPassword: string; newPassword: string }>();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const e = pw.formState.errors;
  return (
    <Card className={className}>
      <CardHeader title="Change password" />
      <form className="space-y-4 p-5" noValidate onSubmit={pw.handleSubmit(async (v) => {
        setMsg(null);
        try { await api.post('/auth/change-password', v); pw.reset(); setMsg({ ok: true, text: 'Password changed.' }); }
        catch (err) { setMsg({ ok: false, text: applyServerErrors(err, pw.setError) }); }
      })}>
        {msg && <Alert tone={msg.ok ? 'success' : 'error'}>{msg.text}</Alert>}
        <Field label="Current password" error={e.currentPassword?.message}>{(id) => <Input id={id} type="password" autoComplete="current-password" {...pw.register('currentPassword', { required: 'Required' })} />}</Field>
        <Field label="New password" error={e.newPassword?.message}>{(id) => <Input id={id} type="password" autoComplete="new-password" {...pw.register('newPassword', { required: 'Required' })} />}</Field>
        <Button type="submit" variant="secondary" className="w-full" loading={pw.formState.isSubmitting}>Update password</Button>
      </form>
    </Card>
  );
}
