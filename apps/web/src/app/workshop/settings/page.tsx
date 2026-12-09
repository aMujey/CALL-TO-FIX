'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { fromMinor, toMinor } from '@ctf/shared';
import { api } from '@/lib/api';
import { date, duration, METHOD_LABELS, priceLabel } from '@/lib/format';
import { useAction } from '@/lib/use-action';
import { Alert, Badge, Button, Card, CardHeader, ErrorState, Field, Input, Modal, PageHeader, Select, Spinner, Tabs } from '@/components/ui';

interface Business { name: string; legalName: string | null; tagline: string | null; email: string | null; phone: string | null; whatsapp: string | null; address: string | null; mapUrl: string | null; currency: string; taxName: string; taxRateBps: number; taxEnabled: boolean; pricesIncludeTax: boolean; taxRegistrationNo: string | null }
interface Hours { weekday: number; opensAt: string; closesAt: string; isClosed: boolean }
interface Overview { business: Business; hours: Hours[]; holidays: { id: string; date: string; name: string }[]; values: Record<string, unknown> }
interface Service { id: string; name: string; durationMinutes: number; priceType: string; price: number | null; bookingMethod: string; bookingSuspended: boolean; suspendedReason: string | null; serviceMethods: string[]; warrantyDays: number | null; isPublished: boolean; category: { name: string }; skills: { skill: { name: string } }[] }
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const VALUE_FIELDS: { key: string; label: string; hint?: string; type: 'number' | 'text' | 'bool' }[] = [
  { key: 'booking.slotMinutes', label: 'Booking slot length (minutes)', hint: '15, 20, 30, 45 or 60', type: 'number' },
  { key: 'booking.leadTimeHours', label: 'Minimum notice for instant booking (hours)', type: 'number' },
  { key: 'booking.maxDaysAhead', label: 'How far ahead customers can book (days)', type: 'number' },
  { key: 'booking.defaultTravelBufferMinutes', label: 'Default travel buffer for on-site jobs (minutes)', type: 'number' },
  { key: 'quotation.validityDays', label: 'Quotation validity (days)', type: 'number' },
  { key: 'warranty.defaultLabourDays', label: 'Default labour warranty (days)', type: 'number' },
  { key: 'warranty.defaultPartsDays', label: 'Default parts warranty (days)', type: 'number' },
  { key: 'invoice.dueDays', label: 'Invoice due after (days)', type: 'number' },
  { key: 'business.operatingHoursText', label: 'Opening hours shown on the website', type: 'text' },
  { key: 'website.testimonialsEnabled', label: 'Show customer reviews on the website', type: 'bool' },
];

function BusinessCard({ b, onSaved }: { b: Business; onSaved: () => void }) {
  const [v, setV] = useState({ ...b, taxRate: String(b.taxRateBps / 100) });
  const act = useAction();
  const s = (k: keyof Business) => (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value });
  return (
    <Card>
      <CardHeader title="Business and tax" />
      <div className="space-y-4 p-5">
        {act.error && <Alert tone="error">{act.error}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Business name" required error={act.fieldErrors.name}>{(id) => <Input id={id} value={v.name} onChange={s('name')} />}</Field>
          <Field label="Legal name">{(id) => <Input id={id} value={v.legalName ?? ''} onChange={s('legalName')} />}</Field>
          <Field label="Phone">{(id) => <Input id={id} value={v.phone ?? ''} onChange={s('phone')} />}</Field>
          <Field label="WhatsApp">{(id) => <Input id={id} value={v.whatsapp ?? ''} onChange={s('whatsapp')} />}</Field>
          <Field label="Email" error={act.fieldErrors.email}>{(id) => <Input id={id} type="email" value={v.email ?? ''} onChange={s('email')} />}</Field>
          <Field label="Map link" error={act.fieldErrors.mapUrl}>{(id) => <Input id={id} value={v.mapUrl ?? ''} onChange={s('mapUrl')} />}</Field>
        </div>
        <Field label="Address">{(id) => <Input id={id} value={v.address ?? ''} onChange={s('address')} />}</Field>
        <Field label="Tagline">{(id) => <Input id={id} value={v.tagline ?? ''} onChange={s('tagline')} />}</Field>
        <div className="rounded-lg bg-slate-50 p-4">
          <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={v.taxEnabled} onChange={(e) => setV({ ...v, taxEnabled: e.target.checked })} /> Charge tax on quotations and invoices</label>
          {v.taxEnabled && (
            <div className="mt-3 grid gap-4 sm:grid-cols-3">
              <Field label="Tax name">{(id) => <Input id={id} value={v.taxName} onChange={s('taxName')} />}</Field>
              <Field label="Rate (%)" error={act.fieldErrors.taxRateBps}>{(id) => <Input id={id} type="number" min={0} max={50} step="0.01" value={v.taxRate} onChange={(e) => setV({ ...v, taxRate: e.target.value })} />}</Field>
              <Field label="Tax registration no.">{(id) => <Input id={id} value={v.taxRegistrationNo ?? ''} onChange={s('taxRegistrationNo')} />}</Field>
              <label className="flex items-center gap-2 text-sm sm:col-span-3"><input type="checkbox" checked={v.pricesIncludeTax} onChange={(e) => setV({ ...v, pricesIncludeTax: e.target.checked })} /> Prices already include tax</label>
            </div>
          )}
          <p className="mt-2 text-xs text-slate-500">Changes apply to new quotations and invoices. Existing documents keep the rate they were created with.</p>
        </div>
        <div className="flex justify-end"><Button loading={act.busy === 'save'} onClick={async () => {
          const { taxRate, currency: _c, ...rest } = v;
          if (await act.run('save', () => api.patch('/settings/business', { ...rest, taxRateBps: Math.round(Number(taxRate) * 100) }))) onSaved();
        }}>Save</Button></div>
      </div>
    </Card>
  );
}

function HoursCard({ hours, holidays, onSaved }: { hours: Hours[]; holidays: Overview['holidays']; onSaved: () => void }) {
  const [days, setDays] = useState(() => [...Array(7)].map((_, i) => hours.find((h) => h.weekday === i) ?? { weekday: i, opensAt: '08:00', closesAt: '17:00', isClosed: true }));
  const [hol, setHol] = useState({ date: '', name: '' });
  const act = useAction();
  const order = [6, 0, 1, 2, 3, 4, 5];
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader title="Working hours" description="Used for booking availability" />
        <div className="space-y-2 p-5">
          {act.error && <Alert tone="error">{act.error}</Alert>}
          {order.map((wd) => { const d = days[wd]!; const up = (p: Partial<Hours>) => setDays(days.map((x) => (x.weekday === wd ? { ...x, ...p } : x))); return (
            <div key={wd} className="flex items-center gap-3">
              <span className="w-24 text-sm font-medium">{DAYS[wd]}</span>
              <label className="flex w-20 items-center gap-1 text-xs"><input type="checkbox" checked={!d.isClosed} onChange={(e) => up({ isClosed: !e.target.checked })} /> Open</label>
              <Input type="time" aria-label={`${DAYS[wd]} opens`} disabled={d.isClosed} value={d.opensAt} onChange={(e) => up({ opensAt: e.target.value })} className="w-28" />
              <span className="text-slate-400">–</span>
              <Input type="time" aria-label={`${DAYS[wd]} closes`} disabled={d.isClosed} value={d.closesAt} onChange={(e) => up({ closesAt: e.target.value })} className="w-28" />
            </div>
          ); })}
          <div className="flex justify-end pt-2"><Button loading={act.busy === 'hours'} onClick={async () => { if (await act.run('hours', () => api.put('/settings/working-hours', { days }))) onSaved(); }}>Save hours</Button></div>
        </div>
      </Card>
      <Card>
        <CardHeader title="Holidays and closures" description="No bookings are offered on these dates" />
        <div className="space-y-3 p-5">
          <div className="flex flex-wrap gap-2">
            <Input type="date" aria-label="Holiday date" value={hol.date} onChange={(e) => setHol({ ...hol, date: e.target.value })} className="w-40" />
            <Input placeholder="Name, e.g. Independence Day" aria-label="Holiday name" value={hol.name} onChange={(e) => setHol({ ...hol, name: e.target.value })} className="min-w-0 flex-1" />
            <Button variant="secondary" loading={act.busy === 'hol'} disabled={!hol.date || hol.name.length < 2} onClick={async () => { if (await act.run('hol', () => api.post('/settings/holidays', hol))) { setHol({ date: '', name: '' }); onSaved(); } }}>Add</Button>
          </div>
          <ul className="divide-y divide-slate-100">
            {!holidays.length && <li className="py-4 text-center text-sm text-slate-500">No upcoming holidays.</li>}
            {holidays.map((h) => <li key={h.id} className="flex items-center justify-between py-2 text-sm"><span>{date(h.date)} · {h.name}</span><button aria-label={`Remove ${h.name}`} className="p-1 text-slate-400 hover:text-red-600" onClick={() => act.run('rm', () => api.del(`/settings/holidays/${h.id}`)).then(onSaved)}><Trash2 className="size-4" /></button></li>)}
          </ul>
        </div>
      </Card>
    </div>
  );
}

function ValuesCard({ values, onSaved }: { values: Record<string, unknown>; onSaved: () => void }) {
  const [v, setV] = useState<Record<string, unknown>>(values);
  const act = useAction();
  return (
    <Card>
      <CardHeader title="Booking and document defaults" />
      <div className="space-y-4 p-5">
        {act.error && <Alert tone="error">{act.error}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          {VALUE_FIELDS.map((f) => f.type === 'bool' ? (
            <label key={f.key} className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={!!v[f.key]} onChange={(e) => setV({ ...v, [f.key]: e.target.checked })} /> {f.label}</label>
          ) : (
            <Field key={f.key} label={f.label} hint={f.hint} error={act.fieldErrors[f.key]}>{(id) => <Input id={id} type={f.type} value={String(v[f.key] ?? '')} onChange={(e) => setV({ ...v, [f.key]: f.type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value })} />}</Field>
          ))}
        </div>
        <div className="flex justify-end"><Button loading={act.busy === 'save'} onClick={async () => { if (await act.run('save', () => api.put('/settings/values', v))) onSaved(); }}>Save</Button></div>
      </div>
    </Card>
  );
}

function ServiceModal({ s, onClose, onSaved }: { s: Service; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState({ ...s, priceStr: s.price != null ? String(fromMinor(s.price)) : '', warrantyStr: s.warrantyDays != null ? String(s.warrantyDays) : '' });
  const act = useAction();
  return (
    <Modal open onClose={onClose} title={s.name} footer={<><Button variant="ghost" onClick={onClose}>Close</Button><Button loading={act.busy === 'save'} onClick={async () => {
      const body = { name: v.name, durationMinutes: Number(v.durationMinutes), priceType: v.priceType, price: v.priceType === 'ON_INSPECTION' ? null : v.priceStr === '' ? null : toMinor(v.priceStr), bookingMethod: v.bookingMethod, bookingSuspended: v.bookingSuspended, suspendedReason: v.bookingSuspended ? v.suspendedReason : null, serviceMethods: v.serviceMethods, warrantyDays: v.warrantyStr === '' ? null : Number(v.warrantyStr), isPublished: v.isPublished };
      if (await act.run('save', () => api.patch(`/settings/services/${s.id}`, body))) { onSaved(); onClose(); }
    }}>Save</Button></>}>
      <div className="space-y-4">
        {act.error && <Alert tone="error">{act.error}</Alert>}
        <Field label="Name" error={act.fieldErrors.name}>{(id) => <Input id={id} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />}</Field>
        <Field label="Booking method" hint="Instant booking needs at least one technician with the matching skill">{(id) => <Select id={id} value={v.bookingMethod} onChange={(e) => setV({ ...v, bookingMethod: e.target.value })}><option value="AUTOMATIC">Instant booking (customer picks a slot)</option><option value="CONFIRMATION_REQUIRED">Workshop confirms the time</option></Select>}</Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={v.bookingSuspended} onChange={(e) => setV({ ...v, bookingSuspended: e.target.checked })} /> Temporarily stop online booking for this service</label>
        {v.bookingSuspended && <Field label="Reason shown to customers" required error={act.fieldErrors.suspendedReason}>{(id) => <Input id={id} value={v.suspendedReason ?? ''} onChange={(e) => setV({ ...v, suspendedReason: e.target.value })} />}</Field>}
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Duration (minutes)" error={act.fieldErrors.durationMinutes}>{(id) => <Input id={id} type="number" min={15} step={15} value={v.durationMinutes} onChange={(e) => setV({ ...v, durationMinutes: Number(e.target.value) })} />}</Field>
          <Field label="Pricing">{(id) => <Select id={id} value={v.priceType} onChange={(e) => setV({ ...v, priceType: e.target.value })}><option value="FIXED">Fixed price</option><option value="FROM">Starting from</option><option value="ON_INSPECTION">After inspection</option></Select>}</Field>
          {v.priceType !== 'ON_INSPECTION' && <Field label="Price (MVR)" error={act.fieldErrors.price}>{(id) => <Input id={id} type="number" min={0} step="0.01" value={v.priceStr} onChange={(e) => setV({ ...v, priceStr: e.target.value })} />}</Field>}
        </div>
        <div>
          <div className="mb-1.5 text-sm font-medium text-slate-700">Service methods</div>
          <div className="flex flex-wrap gap-3">{['WORKSHOP', 'ON_SITE', 'PICKUP_DELIVERY'].map((m) => <label key={m} className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={v.serviceMethods.includes(m)} onChange={(e) => setV({ ...v, serviceMethods: e.target.checked ? [...v.serviceMethods, m] : v.serviceMethods.filter((x) => x !== m) })} />{METHOD_LABELS[m]}</label>)}</div>
          {act.fieldErrors.serviceMethods && <p className="mt-1 text-xs text-red-600">Choose at least one</p>}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Warranty (days)" hint="Blank uses the default">{(id) => <Input id={id} type="number" min={0} value={v.warrantyStr} onChange={(e) => setV({ ...v, warrantyStr: e.target.value })} />}</Field>
          <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" checked={v.isPublished} onChange={(e) => setV({ ...v, isPublished: e.target.checked })} /> Shown on the website</label>
        </div>
      </div>
    </Modal>
  );
}

export default function SettingsPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'business' | 'hours' | 'booking' | 'services'>('business');
  const [saved, setSaved] = useState(false);
  const [svc, setSvc] = useState<Service | null>(null);
  const ov = useQuery({ queryKey: ['settings'], queryFn: () => api.get<Overview>('/settings') });
  const services = useQuery({ queryKey: ['settings-services'], queryFn: () => api.get<Service[]>('/settings/services'), enabled: tab === 'services' });
  const done = () => { qc.invalidateQueries({ queryKey: ['settings'] }); setSaved(true); setTimeout(() => setSaved(false), 2500); };
  if (ov.isLoading) return <Spinner />;
  if (ov.error || !ov.data) return <ErrorState error={ov.error} retry={ov.refetch} />;
  return (
    <>
      <PageHeader title="Settings" />
      {saved && <Alert tone="success" className="mb-4">Saved.</Alert>}
      <div className="mb-5"><Tabs value={tab} onChange={setTab} tabs={[{ value: 'business', label: 'Business & tax' }, { value: 'hours', label: 'Hours & holidays' }, { value: 'booking', label: 'Defaults' }, { value: 'services', label: 'Services & booking' }]} /></div>
      {tab === 'business' && <BusinessCard b={ov.data.business} onSaved={done} />}
      {tab === 'hours' && <HoursCard hours={ov.data.hours} holidays={ov.data.holidays} onSaved={done} />}
      {tab === 'booking' && <ValuesCard values={ov.data.values} onSaved={done} />}
      {tab === 'services' && (
        <Card>
          {services.isLoading ? <Spinner /> : services.error || !services.data ? <ErrorState error={services.error} retry={services.refetch} /> : (
            <ul className="divide-y divide-slate-100">
              {services.data.map((s) => (
                <li key={s.id}><button className="flex w-full flex-col gap-1 px-5 py-3 text-left hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between" onClick={() => setSvc(s)}>
                  <div><div className="text-sm font-medium">{s.category.name} · {s.name}</div><div className="text-xs text-slate-500">{duration(s.durationMinutes)} · {priceLabel(s)} · {s.serviceMethods.map((m) => METHOD_LABELS[m]).join(', ')}{s.skills.length ? ` · needs ${s.skills.map((k) => k.skill.name).join(', ')}` : ''}</div></div>
                  <div className="flex gap-1">
                    <Badge tone={s.bookingMethod === 'AUTOMATIC' ? 'green' : 'brand'}>{s.bookingMethod === 'AUTOMATIC' ? 'Instant' : 'Confirmation'}</Badge>
                    {s.bookingSuspended && <Badge tone="red">Suspended</Badge>}
                    {!s.isPublished && <Badge>Hidden</Badge>}
                  </div>
                </button></li>
              ))}
            </ul>
          )}
        </Card>
      )}
      {svc && <ServiceModal s={svc} onClose={() => setSvc(null)} onSaved={() => { services.refetch(); done(); }} />}
    </>
  );
}
