'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Printer, Send } from 'lucide-react';
import { calculateTotals, fromMinor, toMinor } from '@ctf/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { dateTime, money, statusLabel } from '@/lib/format';
import { useAction } from '@/lib/use-action';
import type { Quotation } from '@/lib/workshop-types';
import { blankLine, LinesEditor, toApiLines, toEditLines, type EditLine } from '@/components/billing/lines-editor';
import { QuotationDocument, QuotationTotals } from '@/components/quotations/quotation-view';
import { Alert, Button, Card, CardHeader, ErrorState, Field, Input, Modal, PageHeader, Select, Spinner, StatusBadge, Textarea } from '@/components/ui';

function Editor({ q, onSaved }: { q: Quotation; onSaved: (q: Quotation) => void }) {
  const [lines, setLines] = useState<EditLine[]>(() => q.items.length ? toEditLines(q.items) : [blankLine()]);
  const [h, setH] = useState({ findings: q.findings, recommendedRepairs: q.recommendedRepairs, notes: q.notes, discount: q.discount ? String(fromMinor(q.discount)) : '', validUntil: q.validUntil?.slice(0, 10) ?? '', estimatedCompletionDate: q.estimatedCompletionDate?.slice(0, 10) ?? '' });
  const act = useAction();
  const items = toApiLines(lines);
  const preview = (() => {
    try {
      const t = calculateTotals({ lines: items.filter((i) => i.quantity > 0), discount: toMinor(h.discount || 0), taxRateBps: q.taxRateBps, pricesIncludeTax: q.pricesIncludeTax });
      return { ...t, taxName: q.taxName, taxRateBps: q.taxRateBps, pricesIncludeTax: q.pricesIncludeTax, currency: q.currency };
    } catch { return null; }
  })();
  const body = () => ({ ...h, discount: toMinor(h.discount || 0), validUntil: h.validUntil || null, estimatedCompletionDate: h.estimatedCompletionDate || null, items });
  const save = () => act.run('save', () => api.put<Quotation>(`/quotations/${q.id}`, body())).then((r) => { if (r) onSaved(r); return r; });
  const send = async () => {
    const saved = await act.run('send', () => api.put<Quotation>(`/quotations/${q.id}`, body()));
    if (!saved) return;
    const sent = await act.run('send', () => api.post<Quotation>(`/quotations/${q.id}/send`));
    onSaved(sent ?? saved);
  };
  const fe = act.fieldErrors;
  return (
    <div className="space-y-5">
      {act.error && <Alert tone="error">{act.error}</Alert>}
      <Card>
        <CardHeader title="Findings and recommendation" />
        <div className="grid gap-4 p-5 sm:grid-cols-2">
          <Field label="Inspection findings" hint="Prefilled from the inspection summary">{(id) => <Textarea id={id} rows={4} value={h.findings} onChange={(e) => setH({ ...h, findings: e.target.value })} />}</Field>
          <Field label="Recommended repairs">{(id) => <Textarea id={id} rows={4} value={h.recommendedRepairs} onChange={(e) => setH({ ...h, recommendedRepairs: e.target.value })} />}</Field>
        </div>
      </Card>
      <Card>
        <CardHeader title="Lines" description={`Prices in ${q.currency}${q.pricesIncludeTax ? `, including ${q.taxName}` : q.taxRateBps ? `, before ${q.taxName}` : ''}`} />
        <LinesEditor lines={lines} onChange={setLines} currency={q.currency} fieldErrors={fe} />
        <div className="grid gap-4 border-t border-slate-100 p-5 sm:grid-cols-3">
          <Field label={`Overall discount (${q.currency})`} error={fe.discount}>{(id) => <Input id={id} type="number" min={0} step="0.01" value={h.discount} onChange={(e) => setH({ ...h, discount: e.target.value })} />}</Field>
          <Field label="Valid until" hint="Default set when sent">{(id) => <Input id={id} type="date" value={h.validUntil} onChange={(e) => setH({ ...h, validUntil: e.target.value })} />}</Field>
          <Field label="Estimated completion">{(id) => <Input id={id} type="date" value={h.estimatedCompletionDate} onChange={(e) => setH({ ...h, estimatedCompletionDate: e.target.value })} />}</Field>
        </div>
        {preview && <QuotationTotals q={preview} />}
        <div className="border-t border-slate-100 p-5"><Field label="Notes for the customer">{(id) => <Textarea id={id} rows={2} value={h.notes} onChange={(e) => setH({ ...h, notes: e.target.value })} />}</Field></div>
      </Card>
      <p className="text-xs text-slate-500">Totals shown here are a preview; the server recalculates every amount when you save.</p>
      <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" loading={act.busy === 'save'} onClick={save}>Save draft</Button>
        <Button loading={act.busy === 'send'} disabled={!items.length} onClick={send}><Send className="size-4" /> Save and send to customer</Button>
      </div>
    </div>
  );
}

export default function QuotationPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const { can } = useAuth();
  const { data: q, isLoading, error, refetch } = useQuery({ queryKey: ['quotation', id], queryFn: () => api.get<Quotation>(`/quotations/${id}`) });
  const act = useAction();
  const [respond, setRespond] = useState(false);
  const [resp, setResp] = useState({ response: 'APPROVE', remarks: '' });
  useEffect(() => { setRespond(false); }, [id]);
  if (isLoading) return <Spinner />;
  if (error || !q) return <ErrorState error={error} retry={refetch} />;
  const write = can('quotations.write');
  const set = (n: Quotation) => { qc.setQueryData(['quotation', n.id], n); qc.invalidateQueries({ queryKey: ['job', q.jobCard.id] }); qc.invalidateQueries({ queryKey: ['quotations'] }); };
  const latest = q.versions[0]?.id === q.id;

  return (
    <>
      <PageHeader
        title={<span className="flex items-center gap-2">{q.number} v{q.version} <StatusBadge status={q.status} className="text-sm" /></span>}
        description={`${q.customer.name} · ${q.customer.mobile}`}
        back={{ href: `/workshop/jobs/${q.jobCard.id}`, label: `Job ${q.jobCard.number}` }}
        actions={q.status !== 'DRAFT' ? <Button variant="secondary" onClick={() => window.print()}><Printer className="size-4" /> Print</Button> : undefined}
      />
      {act.error && <Alert tone="error" className="mb-4">{act.error}</Alert>}
      {!latest && <Alert tone="warning" className="mb-4">This is an older version. <Link className="font-semibold underline" href={`/workshop/quotations/${q.versions[0]!.id}`}>Open the latest version</Link></Alert>}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {q.status === 'DRAFT' && write ? <Editor q={q} onSaved={set} /> : <QuotationDocument q={q} />}
        </div>
        <div className="space-y-5 print:hidden">
          {write && latest && q.status !== 'DRAFT' && (
            <Card className="space-y-2 p-4">
              {q.status === 'SENT' && <Button className="w-full" variant="secondary" onClick={() => setRespond(true)}>Record customer response</Button>}
              {q.status === 'CLARIFICATION_REQUESTED' && <Button className="w-full" variant="secondary" loading={act.busy === 'resend'} onClick={() => act.run('resend', () => api.post<Quotation>(`/quotations/${id}/send`)).then((r) => r && set(r))}>Resend unchanged</Button>}
              {['SENT', 'CLARIFICATION_REQUESTED', 'REJECTED', 'EXPIRED'].includes(q.status) && (
                <Button className="w-full" loading={act.busy === 'revise'} onClick={async () => { const n = await act.run('revise', () => api.post<Quotation>(`/quotations/${id}/revise`)); if (n) { set(n); router.push(`/workshop/quotations/${n.id}`); } }}>Create revised version</Button>
              )}
              {q.status === 'APPROVED' && <p className="text-sm text-emerald-700">Approved {dateTime(q.respondedAt)}. The technician can start the repair.</p>}
            </Card>
          )}
          <Card>
            <CardHeader title="Versions" />
            <ul className="divide-y divide-slate-100">
              {q.versions.map((v) => (
                <li key={v.id}><Link href={`/workshop/quotations/${v.id}`} className={`flex items-center justify-between px-5 py-2.5 text-sm hover:bg-slate-50 ${v.id === q.id ? 'bg-brand-50/50' : ''}`}><span>v{v.version} · {money(v.total, q.currency)}</span><StatusBadge status={v.status} /></Link></li>
              ))}
            </ul>
          </Card>
          <Card>
            <CardHeader title="History" />
            <ol className="space-y-2 p-5">{q.history.map((h, i) => <li key={i} className="text-sm"><span className="font-medium">{statusLabel(h.toStatus)}</span><div className="text-xs text-slate-500">{dateTime(h.createdAt)}{h.note ? ` · ${h.note}` : ''}</div></li>)}</ol>
          </Card>
        </div>
      </div>
      <Modal open={respond} onClose={() => setRespond(false)} size="sm" title="Record customer response" footer={
        <><Button variant="ghost" onClick={() => setRespond(false)}>Back</Button><Button loading={act.busy === 'resp'} onClick={async () => { const r = await act.run('resp', () => api.post<Quotation>(`/quotations/${id}/record-response`, resp)); if (r) { set(r); setRespond(false); } }}>Save</Button></>
      }>
        <div className="space-y-4">
          <p className="text-sm text-slate-600">Use this when the customer answers by phone, WhatsApp or in person.</p>
          <Field label="Response">{(fid) => <Select id={fid} value={resp.response} onChange={(e) => setResp({ ...resp, response: e.target.value })}><option value="APPROVE">Approved</option><option value="REJECT">Rejected</option><option value="CLARIFY">Asked for clarification</option></Select>}</Field>
          <Field label="Remarks" error={act.fieldErrors.remarks}>{(fid) => <Textarea id={fid} rows={3} value={resp.remarks} onChange={(e) => setResp({ ...resp, remarks: e.target.value })} placeholder="e.g. Approved by phone with Ahmed" />}</Field>
        </div>
      </Modal>
    </>
  );
}
