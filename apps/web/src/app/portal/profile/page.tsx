'use client';

import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { applyServerErrors } from '@/lib/forms';
import { Alert, Button, Card, CardHeader, Field, Input, PageHeader, Select, Spinner } from '@/components/ui';

interface Profile { id: string; code: string; name: string; mobile: string; email: string; address: string; island: string; customerType: 'INDIVIDUAL' | 'COMPANY'; companyName: string | null }

export default function ProfilePage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['profile'], queryFn: () => api.get<Profile>('/portal/profile') });
  const { data: biz } = useQuery({ queryKey: ['public-business'], queryFn: () => api.get<{ locations: { name: string }[] }>('/public/business') });
  const form = useForm<Profile>();
  const pw = useForm<{ currentPassword: string; newPassword: string }>();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => { if (data) form.reset({ ...data, companyName: data.companyName ?? '' }); }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  if (isLoading || !data) return <Spinner />;
  const e = form.formState.errors;
  const type = form.watch('customerType');

  return (
    <>
      <PageHeader title="My Profile" description={`Customer ID ${data.code}`} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Contact details" description="Changing your details never affects your equipment history." />
          <form className="space-y-4 p-5" noValidate onSubmit={form.handleSubmit(async (v) => {
            setMsg(null);
            try {
              const { id: _i, code: _c, ...body } = v;
              await api.patch('/portal/profile', { ...body, companyName: body.customerType === 'COMPANY' ? body.companyName || null : null });
              qc.invalidateQueries({ queryKey: ['profile'] });
              qc.invalidateQueries({ queryKey: ['me'] });
              setMsg({ ok: true, text: 'Profile updated.' });
            } catch (err) { setMsg({ ok: false, text: applyServerErrors(err, form.setError) }); }
          })}>
            {msg && <Alert tone={msg.ok ? 'success' : 'error'}>{msg.text}</Alert>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name" error={e.name?.message}>{(id) => <Input id={id} {...form.register('name')} />}</Field>
              <Field label="Customer type">{(id) => <Select id={id} {...form.register('customerType')}><option value="INDIVIDUAL">Individual</option><option value="COMPANY">Company</option></Select>}</Field>
              {type === 'COMPANY' && <Field label="Company name" error={e.companyName?.message}>{(id) => <Input id={id} {...form.register('companyName')} />}</Field>}
              <Field label="Mobile" error={e.mobile?.message}>{(id) => <Input id={id} type="tel" {...form.register('mobile')} />}</Field>
              <Field label="Email" error={e.email?.message}>{(id) => <Input id={id} type="email" {...form.register('email')} />}</Field>
              <Field label="Island / location" error={e.island?.message}>{(id) => <Select id={id} {...form.register('island')}>{(biz?.locations ?? [{ name: data.island }]).map((l) => <option key={l.name} value={l.name}>{l.name}</option>)}</Select>}</Field>
              <Field label="Address" error={e.address?.message}>{(id) => <Input id={id} {...form.register('address')} />}</Field>
            </div>
            <div className="flex justify-end"><Button type="submit" loading={form.formState.isSubmitting}>Save changes</Button></div>
          </form>
        </Card>
        <Card>
          <CardHeader title="Change password" />
          <form className="space-y-4 p-5" noValidate onSubmit={pw.handleSubmit(async (v) => {
            setPwMsg(null);
            try { await api.post('/auth/change-password', v); pw.reset(); setPwMsg({ ok: true, text: 'Password changed.' }); }
            catch (err) { setPwMsg({ ok: false, text: applyServerErrors(err, pw.setError) }); }
          })}>
            {pwMsg && <Alert tone={pwMsg.ok ? 'success' : 'error'}>{pwMsg.text}</Alert>}
            <Field label="Current password" error={pw.formState.errors.currentPassword?.message}>{(id) => <Input id={id} type="password" autoComplete="current-password" {...pw.register('currentPassword', { required: 'Required' })} />}</Field>
            <Field label="New password" error={pw.formState.errors.newPassword?.message}>{(id) => <Input id={id} type="password" autoComplete="new-password" {...pw.register('newPassword', { required: 'Required' })} />}</Field>
            <Button type="submit" variant="secondary" className="w-full" loading={pw.formState.isSubmitting}>Update password</Button>
          </form>
        </Card>
      </div>
    </>
  );
}
