'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CalendarCheck, Clock, Plus } from 'lucide-react';
import { api, ApiError, type Page } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { BOOKING_LABELS, cn, dateTime, duration, equipmentName, METHOD_LABELS, priceLabel, todayInTz } from '@/lib/format';
import type { CatalogueCategory, EquipmentSummary, ServiceRequest } from '@/lib/types';
import { CategoryIcon } from '@/components/icons';
import { SlotPicker } from '@/components/booking/slot-picker';
import { PhotoUploader, type Uploaded } from '@/components/photo-uploader';
import { Alert, Button, Card, CardHeader, EmptyState, Field, Input, PageHeader, Select, Spinner, Textarea } from '@/components/ui';
import { buttonClass } from '@/components/ui/styles';

export function RequestWizard() {
  const sp = useSearchParams();
  const router = useRouter();
  const qc = useQueryClient();
  useAuth();

  const [equipmentId, setEquipmentId] = useState<string | null>(sp.get('equipment'));
  const [serviceId, setServiceId] = useState<string | null>(sp.get('service'));
  const [method, setMethod] = useState<string>('');
  const [location, setLocation] = useState('');
  const [problem, setProblem] = useState('');
  const [comments, setComments] = useState('');
  const [preferredDate, setPreferredDate] = useState('');
  const [preferredTime, setPreferredTime] = useState('');
  const [slot, setSlot] = useState<string | null>(null);
  const [files, setFiles] = useState<Uploaded[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const eqQ = useQuery({ queryKey: ['my-equipment', 'all'], queryFn: () => api.get<Page<EquipmentSummary>>('/equipment', { pageSize: 100 }) });
  const catQ = useQuery({ queryKey: ['catalogue'], queryFn: () => api.get<CatalogueCategory[]>('/public/catalogue'), staleTime: 300_000 });
  const profileQ = useQuery({ queryKey: ['profile'], queryFn: () => api.get<{ address: string; island: string }>('/portal/profile') });

  const equipment = eqQ.data?.items.find((e) => e.id === equipmentId) ?? null;
  const services = useMemo(() => {
    if (!catQ.data || !equipment) return [];
    return catQ.data.filter((c) => !c.equipmentCategoryId || c.equipmentCategoryId === equipment.category.id).flatMap((c) => c.services.map((s) => ({ ...s, categoryName: c.name })));
  }, [catQ.data, equipment]);
  const service = services.find((s) => s.id === serviceId) ?? null;
  const automatic = service?.bookingMethod === 'AUTOMATIC' && !service.bookingSuspended;

  // A service picked on the website may belong to another category: when equipment is chosen, drop an invalid service.
  useEffect(() => {
    if (equipment && serviceId && catQ.data && !services.some((s) => s.id === serviceId)) setServiceId(null);
  }, [equipment, serviceId, services, catQ.data]);
  useEffect(() => {
    if (service && !service.serviceMethods.includes(method)) setMethod(service.serviceMethods[0] ?? 'WORKSHOP');
    setSlot(null);
  }, [service]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (method && method !== 'WORKSHOP' && !location && profileQ.data) setLocation([profileQ.data.address, profileQ.data.island].filter(Boolean).join(', '));
    setSlot(null);
  }, [method]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!equipmentId && eqQ.data?.items.length === 1) setEquipmentId(eqQ.data.items[0]!.id);
  }, [eqQ.data, equipmentId]);

  const submit = async () => {
    setError(null);
    setFieldErrors({});
    if (!equipment || !service) return;
    setSubmitting(true);
    try {
      const sr = await api.post<ServiceRequest>('/service-requests', {
        equipmentId: equipment.id,
        serviceId: service.id,
        problemDescription: problem,
        serviceMethod: method,
        serviceLocation: method === 'WORKSHOP' ? '' : location,
        comments,
        preferredDate: automatic ? null : preferredDate || null,
        preferredTime: automatic ? null : preferredTime || null,
        slotStart: automatic ? slot ?? undefined : undefined,
        attachmentIds: files.map((f) => f.id),
      });
      qc.invalidateQueries({ queryKey: ['portal-summary'] });
      qc.invalidateQueries({ queryKey: ['my-requests'] });
      qc.invalidateQueries({ queryKey: ['notifications'] });
      router.replace(`/portal/requests/${sr.id}?new=1`);
    } catch (e) {
      if (e instanceof ApiError) {
        setFieldErrors(e.fieldErrors);
        setError(e.message);
        if (e.status === 409) {
          setSlot(null);
          qc.invalidateQueries({ queryKey: ['availability'] });
        }
      } else setError('Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (eqQ.isLoading || catQ.isLoading) return <Spinner />;

  if (!eqQ.data?.items.length) {
    return (
      <>
        <PageHeader title="Request a service" />
        <Card>
          <EmptyState title="Register your equipment first" description="Service requests are linked to an equipment item so its history is kept." action={<Link href="/portal/equipment/new" className={buttonClass('accent')}><Plus className="size-4" /> Register equipment</Link>} />
        </Card>
      </>
    );
  }

  const canSubmit = equipment && service && method && problem.trim().length >= 5 && (!automatic || slot) && (method === 'WORKSHOP' || location.trim());

  return (
    <>
      <PageHeader title="Request a service" description="Tell us what needs fixing. Instant-booking services let you pick a time now." />
      {error && <Alert tone="error" className="mb-4">{error}</Alert>}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="1. Which equipment?" actions={<Link href="/portal/equipment/new" className="text-sm font-semibold text-brand-700">+ Add new</Link>} />
            <div className="grid gap-2 p-4 sm:grid-cols-2">
              {eqQ.data.items.map((e) => (
                <button key={e.id} type="button" onClick={() => setEquipmentId(e.id)} className={cn('flex items-center gap-3 rounded-lg border p-3 text-left', equipmentId === e.id ? 'border-brand-600 bg-brand-50' : 'border-slate-200 hover:border-brand-300')}>
                  <CategoryIcon name={e.category.icon} className="size-6 shrink-0 text-brand-600" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{equipmentName(e)}</span>
                    <span className="block truncate text-xs text-slate-500">{e.category.name} · {e.code}</span>
                  </span>
                </button>
              ))}
            </div>
            {fieldErrors.equipmentId && <p className="px-5 pb-3 text-xs font-medium text-red-600">{fieldErrors.equipmentId}</p>}
          </Card>

          {equipment && (
            <Card>
              <CardHeader title="2. Which service?" />
              <div className="grid gap-2 p-4 sm:grid-cols-2">
                {services.map((s) => (
                  <button key={s.id} type="button" onClick={() => setServiceId(s.id)} className={cn('rounded-lg border p-3 text-left', serviceId === s.id ? 'border-brand-600 bg-brand-50' : 'border-slate-200 hover:border-brand-300')}>
                    <span className="block text-sm font-semibold">{s.name}</span>
                    <span className="mt-0.5 block text-xs text-slate-500">{priceLabel(s)} · {duration(s.durationMinutes)}</span>
                    <span className={cn('mt-1 inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold', s.bookingMethod === 'AUTOMATIC' && !s.bookingSuspended ? 'bg-emerald-50 text-emerald-700' : s.bookingMethod === 'EMERGENCY' ? 'bg-red-50 text-red-700' : 'bg-slate-100 text-slate-600')}>
                      {s.bookingSuspended ? 'Workshop confirms time' : BOOKING_LABELS[s.bookingMethod]}
                    </span>
                  </button>
                ))}
              </div>
              {fieldErrors.serviceId && <p className="px-5 pb-3 text-xs font-medium text-red-600">{fieldErrors.serviceId}</p>}
            </Card>
          )}

          {service && (
            <Card>
              <CardHeader title="3. Problem & service details" />
              <div className="space-y-4 p-5">
                <Field label="Describe the problem" required error={fieldErrors.problemDescription}>
                  {(id) => <Textarea id={id} value={problem} onChange={(e) => setProblem(e.target.value)} placeholder="What is happening? When did it start? Any noises, leaks or error codes?" />}
                </Field>
                <div>
                  <div className="mb-1.5 text-sm font-medium text-slate-700">Service method</div>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {service.serviceMethods.map((m) => (
                      <button key={m} type="button" onClick={() => setMethod(m)} className={cn('rounded-lg border p-3 text-sm font-medium', method === m ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-slate-200 hover:border-brand-300')}>{METHOD_LABELS[m]}</button>
                    ))}
                  </div>
                  {fieldErrors.serviceMethod && <p className="mt-1 text-xs font-medium text-red-600">{fieldErrors.serviceMethod}</p>}
                </div>
                {method !== 'WORKSHOP' && (
                  <Field label={method === 'ON_SITE' ? 'Service address' : 'Collection address'} required error={fieldErrors.serviceLocation}>
                    {(id) => <Input id={id} value={location} onChange={(e) => setLocation(e.target.value)} />}
                  </Field>
                )}
                <div>
                  <div className="mb-1.5 text-sm font-medium text-slate-700">Photos or videos (optional)</div>
                  <PhotoUploader value={files} onChange={setFiles} context="REQUEST" />
                </div>
                <Field label="Additional comments" error={fieldErrors.comments}>{(id) => <Textarea id={id} rows={2} value={comments} onChange={(e) => setComments(e.target.value)} />}</Field>
              </div>
            </Card>
          )}

          {service && method && (
            <Card>
              <CardHeader title={automatic ? '4. Choose a time' : '4. Preferred time'} description={automatic ? 'These times are available right now and will be reserved for you.' : 'The workshop will confirm or propose a time.'} />
              <div className="p-5">
                {automatic ? (
                  <>
                    <SlotPicker serviceId={service.id} serviceMethod={method} island={profileQ.data?.island} value={slot} onChange={setSlot} />
                    {fieldErrors.slotStart && <p className="mt-2 text-xs font-medium text-red-600">{fieldErrors.slotStart}</p>}
                  </>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {service.bookingMethod === 'EMERGENCY' && <Alert tone="warning" className="sm:col-span-2">Emergency requests are prioritised. For immediate help please also call us.</Alert>}
                    <Field label="Preferred date" error={fieldErrors.preferredDate}>{(id) => <Input id={id} type="date" min={todayInTz()} value={preferredDate} onChange={(e) => setPreferredDate(e.target.value)} />}</Field>
                    <Field label="Preferred time" error={fieldErrors.preferredTime}>
                      {(id) => (
                        <Select id={id} value={preferredTime} onChange={(e) => setPreferredTime(e.target.value)}>
                          <option value="">Any time</option>
                          <option value="09:00">Morning (around 9 AM)</option>
                          <option value="12:00">Midday (around 12 PM)</option>
                          <option value="15:00">Afternoon (around 3 PM)</option>
                        </Select>
                      )}
                    </Field>
                  </div>
                )}
              </div>
            </Card>
          )}
        </div>

        <div>
          <Card className="sticky top-20">
            <CardHeader title="Summary" />
            <div className="space-y-3 p-5 text-sm">
              <Row label="Equipment" value={equipment ? equipmentName(equipment) : '—'} />
              <Row label="Service" value={service?.name ?? '—'} />
              {service && <Row label="Estimated price" value={priceLabel(service)} />}
              {method && <Row label="Method" value={METHOD_LABELS[method]} />}
              {automatic && <Row label="Appointment" value={slot ? dateTime(slot) : 'Choose a time'} />}
              {service && (
                <p className="flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                  {automatic ? <CalendarCheck className="size-4 shrink-0 text-emerald-600" /> : service.bookingMethod === 'EMERGENCY' ? <AlertTriangle className="size-4 shrink-0 text-red-600" /> : <Clock className="size-4 shrink-0 text-brand-600" />}
                  {automatic ? 'Your appointment is confirmed immediately.' : 'We will review your request and confirm a time with you.'} Final price is confirmed in a quotation you approve.
                </p>
              )}
              <Button variant="accent" size="lg" className="w-full" disabled={!canSubmit} loading={submitting} onClick={submit}>
                {automatic ? 'Confirm booking' : 'Submit request'}
              </Button>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-slate-500">{label}</span>
      <span className="text-right font-medium text-slate-900">{value}</span>
    </div>
  );
}
