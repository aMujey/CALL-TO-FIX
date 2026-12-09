import { formatMoney, STATUS_LABELS } from '@ctf/shared';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const cn = (...v: ClassValue[]) => twMerge(clsx(v));

export const TZ = 'Indian/Maldives';

export const money = (minor: number | null | undefined, currency = 'MVR') => formatMoney(minor ?? 0, currency);

export function dateTime(v: string | Date | null | undefined, tz = TZ) {
  if (!v) return '—';
  return new Intl.DateTimeFormat('en-GB', { timeZone: tz, day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(v));
}

export function date(v: string | Date | null | undefined, tz = TZ) {
  if (!v) return '—';
  // Calendar dates (@db.Date) arrive as midnight UTC: format them in UTC to avoid shifting the day.
  const isDateOnly = typeof v === 'string' && /T00:00:00(\.000)?Z$/.test(v);
  return new Intl.DateTimeFormat('en-GB', { timeZone: isDateOnly ? 'UTC' : tz, day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(v));
}

export function time(v: string | Date, tz = TZ) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(v));
}

export function dayLabel(dateStr: string) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${dateStr}T00:00:00Z`));
}

export function todayInTz(tz = TZ) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date());
}

export const statusLabel = (s: string) => STATUS_LABELS[s] ?? s.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

export const METHOD_LABELS: Record<string, string> = {
  WORKSHOP: 'Workshop repair',
  ON_SITE: 'On-site service',
  PICKUP_DELIVERY: 'Collection & delivery',
};

export const BOOKING_LABELS: Record<string, string> = {
  AUTOMATIC: 'Instant booking',
  CONFIRMATION_REQUIRED: 'Workshop confirms time',
  REQUEST_ONLY: 'Request a quote',
  EMERGENCY: 'Emergency / priority',
};

export function priceLabel(s: { priceType: string; price: number | null }, currency = 'MVR') {
  if (s.priceType === 'ON_INSPECTION' || s.price == null) return 'Price after inspection';
  return s.priceType === 'FROM' ? `From ${money(s.price, currency)}` : money(s.price, currency);
}

export function duration(min: number) {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export const equipmentName = (e: { name?: string | null; brand?: string; model?: string; category?: { name: string } }) =>
  e.name || [e.brand, e.model].filter(Boolean).join(' ') || e.category?.name || 'Equipment';
