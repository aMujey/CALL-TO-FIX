import Link from 'next/link';
import { CalendarCheck, Clock, ShieldCheck } from 'lucide-react';
import { BOOKING_LABELS, duration, METHOD_LABELS, priceLabel } from '@/lib/format';
import { buttonClass } from '@/components/ui/styles';
import type { PublicService } from './data';

export function ServiceCard({ s, categoryName }: { s: PublicService; categoryName: string }) {
  return (
    <article className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-semibold text-slate-900">{s.name}</h3>
        {s.bookingMethod === 'AUTOMATIC' && !s.bookingSuspended && (
          <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">Instant booking</span>
        )}
        {s.bookingMethod === 'EMERGENCY' && <span className="shrink-0 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700">Priority</span>}
      </div>
      <p className="mt-1 text-xs font-medium text-slate-500">{categoryName}</p>
      <p className="mt-2 flex-1 text-sm text-slate-600">{s.description}</p>
      <dl className="mt-4 space-y-1.5 text-xs text-slate-600">
        <div className="flex items-center gap-2"><Clock className="size-3.5" /> <dt className="sr-only">Duration</dt><dd>Approx. {duration(s.durationMinutes)}</dd></div>
        <div className="flex items-center gap-2"><CalendarCheck className="size-3.5" /> <dt className="sr-only">Booking</dt><dd>{s.bookingSuspended ? 'Online booking paused – request only' : BOOKING_LABELS[s.bookingMethod]} · {s.serviceMethods.map((m) => METHOD_LABELS[m]).join(', ')}</dd></div>
        {s.warrantyDays ? <div className="flex items-center gap-2"><ShieldCheck className="size-3.5" /> <dt className="sr-only">Warranty</dt><dd>{s.warrantyDays}-day warranty</dd></div> : null}
      </dl>
      <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <span className="text-sm font-bold text-brand-800">{priceLabel(s)}</span>
        <Link href={`/book?service=${s.id}`} className={buttonClass('accent', 'sm')}>
          {s.bookingMethod === 'AUTOMATIC' && !s.bookingSuspended ? 'Book now' : 'Request'}
        </Link>
      </div>
    </article>
  );
}
