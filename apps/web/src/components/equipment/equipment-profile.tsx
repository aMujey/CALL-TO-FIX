'use client';

import Link from 'next/link';
import { useState } from 'react';
import { QrCode } from 'lucide-react';
import type { EquipmentDetail } from '@/lib/types';
import { date, dateTime, equipmentName, money, statusLabel } from '@/lib/format';
import { CategoryIcon } from '@/components/icons';
import { Badge, Card, CardHeader, DescriptionList, EmptyState, Modal, StatusBadge, Tabs } from '@/components/ui';

type Tab = 'details' | 'history' | 'parts' | 'invoices' | 'warranty' | 'maintenance';

const INTERVAL: Record<string, string> = { DAYS: 'days', MONTHS: 'months', MILEAGE_KM: 'km', RUNNING_HOURS: 'running hours' };

export function EquipmentProfile({ eq, requestHref, requestLinkBase, jobLinkBase, actions }: { eq: EquipmentDetail; requestHref?: string; requestLinkBase: string; jobLinkBase?: string; actions?: React.ReactNode }) {
  const [tab, setTab] = useState<Tab>('details');
  const [qr, setQr] = useState(false);
  const photos = eq.attachments.filter((a) => a.kind === 'PHOTO');
  const parts = eq.jobCards.flatMap((j) => j.parts.map((p) => ({ ...p, job: j.number })));
  const inspections = eq.jobCards.flatMap((j) => j.inspections.map((i) => ({ ...i, job: j.number })));
  const fieldDefs = eq.category.fieldDefinitions ?? [];

  return (
    <>
      <Card className="mb-6 flex flex-col gap-5 p-5 sm:flex-row sm:items-center">
        <div className="size-24 shrink-0 overflow-hidden rounded-xl bg-brand-50">
          {photos[0] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/v1/files/${photos[0].id}`} alt="" className="size-full object-cover" />
          ) : (
            <div className="grid size-full place-items-center text-brand-600"><CategoryIcon name={eq.category.icon} className="size-10" /></div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold">{equipmentName(eq)}</h1>
            {!eq.isActive && <Badge tone="red">Archived</Badge>}
          </div>
          <p className="text-sm text-slate-500">{eq.category.name}{eq.type ? ` · ${eq.type.name}` : ''} · <span className="font-mono">{eq.code}</span></p>
          <div className="mt-3 flex flex-wrap gap-2">
            {requestHref && eq.isActive && <Link href={requestHref} className="inline-flex h-9 items-center rounded-lg bg-accent-500 px-4 text-sm font-semibold text-white hover:bg-accent-600">New service request</Link>}
            <button onClick={() => setQr(true)} className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold hover:bg-slate-50"><QrCode className="size-4" /> QR code</button>
            {actions}
          </div>
        </div>
      </Card>

      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'details', label: 'Details' },
          { value: 'history', label: 'Service history', count: eq.serviceRequests.length + eq.jobCards.length },
          { value: 'parts', label: 'Parts & inspections', count: parts.length + inspections.length },
          { value: 'invoices', label: 'Invoices', count: eq.invoices.length },
          { value: 'warranty', label: 'Warranty', count: eq.warranties.length },
          { value: 'maintenance', label: 'Maintenance', count: eq.maintenanceSchedules.length },
        ]}
      />

      <div className="mt-4">
        {tab === 'details' && (
          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="p-5 lg:col-span-2">
              <DescriptionList
                items={[
                  { label: 'Brand', value: eq.brand },
                  { label: 'Model', value: eq.model },
                  { label: 'Serial number', value: eq.serialNumber },
                  { label: 'Location', value: eq.location },
                  { label: 'Purchase date', value: date(eq.purchaseDate) },
                  { label: 'Installation date', value: date(eq.installationDate) },
                  { label: 'Manufacturer warranty expiry', value: date(eq.warrantyExpiry) },
                  ...fieldDefs.map((f) => ({ label: f.unit ? `${f.label} (${f.unit})` : f.label, value: eq.customFields?.[f.key] === undefined ? '' : String(eq.customFields[f.key]) })),
                  { label: 'Remarks', value: eq.remarks },
                ]}
              />
            </Card>
            <Card className="p-5">
              <h3 className="mb-3 text-sm font-semibold">Photographs</h3>
              {photos.length === 0 ? <p className="text-sm text-slate-500">No photos.</p> : (
                <div className="grid grid-cols-3 gap-2">
                  {photos.map((p) => (
                    <a key={p.id} href={`/api/v1/files/${p.id}`} target="_blank" rel="noreferrer" className="aspect-square overflow-hidden rounded-lg bg-slate-100">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/api/v1/files/${p.id}`} alt={p.fileName} className="size-full object-cover" />
                    </a>
                  ))}
                </div>
              )}
            </Card>
          </div>
        )}

        {tab === 'history' && (
          <Card>
            {eq.serviceRequests.length + eq.jobCards.length === 0 ? <EmptyState title="No service history yet" /> : (
              <ul className="divide-y divide-slate-100">
                {eq.jobCards.map((j) => (
                  <li key={j.id} className="px-5 py-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-medium">{jobLinkBase ? <Link className="hover:text-brand-700" href={`${jobLinkBase}/${j.id}`}>{j.service.name}</Link> : j.service.name} <span className="text-sm font-normal text-slate-500">· {j.number}</span></div>
                      <StatusBadge status={j.status} />
                    </div>
                    <div className="mt-1 text-sm text-slate-500">Received {dateTime(j.receivedAt)}{j.closedAt ? ` · Closed ${date(j.closedAt)}` : ''}</div>
                    {j.workPerformed && <p className="mt-1 text-sm text-slate-700">{j.workPerformed}</p>}
                  </li>
                ))}
                {eq.serviceRequests.filter((r) => r.status !== 'CONVERTED').map((r) => (
                  <li key={r.id}>
                    <Link href={`${requestLinkBase}/${r.id}`} className="block px-5 py-4 hover:bg-slate-50">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-medium">{r.service.name} <span className="text-sm font-normal text-slate-500">· {r.number}</span></div>
                        <StatusBadge status={r.status} />
                      </div>
                      <div className="mt-1 line-clamp-1 text-sm text-slate-500">{date(r.createdAt)} · {r.problemDescription}</div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}

        {tab === 'parts' && (
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader title="Replaced spare parts" />
              {parts.length === 0 ? <EmptyState title="No parts replaced yet" /> : (
                <ul className="divide-y divide-slate-100">{parts.map((p) => <li key={p.id} className="flex justify-between px-5 py-3 text-sm"><span>{p.description} × {Number(p.quantity)}</span><span className="text-slate-500">{p.job} · {date(p.createdAt)}</span></li>)}</ul>
              )}
            </Card>
            <Card>
              <CardHeader title="Inspection reports" />
              {inspections.length === 0 ? <EmptyState title="No inspections yet" /> : (
                <ul className="divide-y divide-slate-100">{inspections.map((i) => <li key={i.id} className="px-5 py-3 text-sm"><div className="font-medium">{i.job} · {date(i.completedAt)}</div><div className="text-slate-600">{i.summary || 'Inspection completed'}</div></li>)}</ul>
              )}
            </Card>
          </div>
        )}

        {tab === 'invoices' && (
          <Card>
            {eq.invoices.length === 0 ? <EmptyState title="No invoices for this equipment" /> : (
              <ul className="divide-y divide-slate-100">{eq.invoices.map((i) => <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm"><span className="font-medium">{i.number} · {date(i.issuedAt)}</span><span>{money(i.total, i.currency)} <StatusBadge status={i.paymentStatus} className="ml-2" /></span></li>)}</ul>
            )}
          </Card>
        )}

        {tab === 'warranty' && (
          <Card>
            {eq.warranties.length === 0 ? <EmptyState title="No repair warranties recorded" description="Warranties are registered automatically when a repair is completed." /> : (
              <ul className="divide-y divide-slate-100">
                {eq.warranties.map((w) => (
                  <li key={w.id} className="px-5 py-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-medium">{statusLabel(w.type)} warranty · {w.jobCard.number}</span><StatusBadge status={w.status} /></div>
                    <div className="text-slate-600">{date(w.startsOn)} – {date(w.endsOn)} · {w.coveredComponents}</div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}

        {tab === 'maintenance' && (
          <Card>
            {eq.maintenanceSchedules.length === 0 ? <EmptyState title="No maintenance schedule" /> : (
              <ul className="divide-y divide-slate-100">
                {eq.maintenanceSchedules.map((m) => (
                  <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
                    <div>
                      <div className="font-medium">{m.service?.name ?? m.plan?.name}</div>
                      <div className="text-slate-500">Every {m.intervalValue} {INTERVAL[m.intervalType]}{m.lastServiceOn ? ` · last done ${date(m.lastServiceOn)}` : ''}</div>
                    </div>
                    <div className="text-right">
                      {m.nextDueOn ? <div>Next due <b>{date(m.nextDueOn)}</b></div> : m.nextDueMeter ? <div>Next due at <b>{m.nextDueMeter.toLocaleString()} {INTERVAL[m.intervalType]}</b></div> : <div className="text-slate-500">Starts after first service</div>}
                      {requestHref && m.service && <Link href={`${requestHref}&service=${m.service.id}`} className="text-xs font-semibold text-brand-700">Book this service →</Link>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </div>

      <Modal open={qr} onClose={() => setQr(false)} title={`QR code · ${eq.code}`} size="sm">
        <div className="flex flex-col items-center gap-3 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/v1/equipment/${eq.id}/qr.png`} alt={`QR code for ${eq.code}`} className="size-60" />
          <p className="text-sm text-slate-600">Stick this on your equipment. Scanning it opens this record for you or the workshop.</p>
          <a href={`/api/v1/equipment/${eq.id}/qr.png`} download={`${eq.code}.png`} className="text-sm font-semibold text-brand-700">Download PNG</a>
        </div>
      </Modal>
    </>
  );
}
