'use client';

/**
 * CALL TO FIX design system: small, consistent building blocks used by every screen.
 */
import Link from 'next/link';
import { forwardRef, useEffect, useId, type ComponentProps, type ReactNode } from 'react';
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Inbox, Info, Loader2, X } from 'lucide-react';
import { cn, statusLabel } from '@/lib/format';

// ── Button ─────────────────────────────────────────────────

import { buttonClass, type Size, type Variant } from './styles';
export { buttonClass };

export const Button = forwardRef<HTMLButtonElement, ComponentProps<'button'> & { variant?: Variant; size?: Size; loading?: boolean }>(
  function Button({ variant = 'primary', size = 'md', loading, className, children, disabled, type = 'button', ...rest }, ref) {
    return (
      <button ref={ref} type={type} className={buttonClass(variant, size, className)} disabled={disabled || loading} {...rest}>
        {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {children}
      </button>
    );
  },
);

export function ButtonLink({ href, variant = 'primary', size = 'md', className, children }: { href: string; variant?: Variant; size?: Size; className?: string; children: ReactNode }) {
  return (
    <Link href={href} className={buttonClass(variant, size, className)}>
      {children}
    </Link>
  );
}

// ── Form controls ──────────────────────────────────────────

const inputBase =
  'block w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 disabled:bg-slate-100 aria-[invalid=true]:border-red-500';

export const Input = forwardRef<HTMLInputElement, ComponentProps<'input'>>(function Input({ className, ...rest }, ref) {
  return <input ref={ref} className={cn(inputBase, 'h-10', className)} {...rest} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, ComponentProps<'textarea'>>(function Textarea({ className, rows = 4, ...rest }, ref) {
  return <textarea ref={ref} rows={rows} className={cn(inputBase, 'py-2', className)} {...rest} />;
});

export const Select = forwardRef<HTMLSelectElement, ComponentProps<'select'>>(function Select({ className, children, ...rest }, ref) {
  return (
    <select ref={ref} className={cn(inputBase, 'h-10 pr-8', className)} {...rest}>
      {children}
    </select>
  );
});

export function Field({ label, error, hint, required, children, className }: { label: string; error?: string; hint?: string; required?: boolean; children: (id: string) => ReactNode; className?: string }) {
  const id = useId();
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={id} className="block text-sm font-medium text-slate-700">
        {label}
        {required && <span className="ml-0.5 text-red-600">*</span>}
      </label>
      {children(id)}
      {error ? <p className="text-xs font-medium text-red-600">{error}</p> : hint ? <p className="text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

// ── Surfaces ───────────────────────────────────────────────

export function Card({ className, children, ...rest }: ComponentProps<'div'>) {
  return (
    <div className={cn('rounded-xl border border-slate-200 bg-white shadow-card', className)} {...rest}>
      {children}
    </div>
  );
}

export function CardHeader({ title, description, actions, className }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4', className)}>
      <div>
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-slate-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function PageHeader({ title, description, actions, back }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className="mb-6">
      {back && (
        <Link href={back.href} className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-800">
          <ChevronLeft className="size-4" />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
          {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function StatCard({ label, value, icon, href, tone = 'brand', hint }: { label: string; value: ReactNode; icon?: ReactNode; href?: string; tone?: 'brand' | 'accent' | 'green' | 'red' | 'slate'; hint?: string }) {
  const tones = {
    brand: 'bg-brand-50 text-brand-700',
    accent: 'bg-accent-50 text-accent-600',
    green: 'bg-emerald-50 text-emerald-700',
    red: 'bg-red-50 text-red-700',
    slate: 'bg-slate-100 text-slate-600',
  };
  const body = (
    <Card className={cn('flex items-center gap-4 p-4', href && 'transition hover:border-brand-300 hover:shadow-md')}>
      {icon && <div className={cn('grid size-11 shrink-0 place-items-center rounded-lg', tones[tone])}>{icon}</div>}
      <div className="min-w-0">
        <div className="text-2xl font-bold leading-tight text-slate-900">{value}</div>
        <div className="truncate text-sm text-slate-500">{label}</div>
        {hint && <div className="text-xs text-slate-400">{hint}</div>}
      </div>
    </Card>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

// ── Status ─────────────────────────────────────────────────

const STATUS_TONES: Record<string, string> = {
  NEW: 'bg-sky-50 text-sky-700 ring-sky-200',
  UNDER_REVIEW: 'bg-amber-50 text-amber-700 ring-amber-200',
  ACCEPTED: 'bg-brand-50 text-brand-700 ring-brand-200',
  APPOINTMENT_PROPOSED: 'bg-violet-50 text-violet-700 ring-violet-200',
  APPOINTMENT_CONFIRMED: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  CONVERTED: 'bg-brand-50 text-brand-700 ring-brand-200',
  REJECTED: 'bg-red-50 text-red-700 ring-red-200',
  CANCELLED: 'bg-slate-100 text-slate-600 ring-slate-200',
  PROPOSED: 'bg-violet-50 text-violet-700 ring-violet-200',
  CONFIRMED: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  DECLINED: 'bg-red-50 text-red-700 ring-red-200',
  CHECKED_IN: 'bg-brand-50 text-brand-700 ring-brand-200',
  COMPLETED: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  NO_SHOW: 'bg-red-50 text-red-700 ring-red-200',
  READY_FOR_COLLECTION: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  DELIVERED: 'bg-slate-100 text-slate-700 ring-slate-200',
  CLOSED: 'bg-slate-100 text-slate-600 ring-slate-200',
  AWAITING_CUSTOMER_APPROVAL: 'bg-accent-50 text-accent-700 ring-accent-100',
  AWAITING_SPARE_PARTS: 'bg-amber-50 text-amber-700 ring-amber-200',
  UNPAID: 'bg-red-50 text-red-700 ring-red-200',
  PARTIALLY_PAID: 'bg-amber-50 text-amber-700 ring-amber-200',
  PAID: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  REFUNDED: 'bg-slate-100 text-slate-700 ring-slate-200',
  SENT: 'bg-accent-50 text-accent-700 ring-accent-100',
  APPROVED: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  DRAFT: 'bg-slate-100 text-slate-600 ring-slate-200',
  ACTIVE: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  EXPIRED: 'bg-slate-100 text-slate-600 ring-slate-200',
  ISSUED: 'bg-brand-50 text-brand-700 ring-brand-200',
  VOID: 'bg-red-50 text-red-700 ring-red-200',
  VALID: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  REVERSED: 'bg-red-50 text-red-700 ring-red-200',
  ORDERED: 'bg-sky-50 text-sky-700 ring-sky-200',
  PARTIALLY_RECEIVED: 'bg-amber-50 text-amber-700 ring-amber-200',
  RECEIVED: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  FLAGGED: 'bg-amber-50 text-amber-700 ring-amber-200',
  PAUSED: 'bg-slate-100 text-slate-600 ring-slate-200',
  ENDED: 'bg-slate-100 text-slate-600 ring-slate-200',
};

export function StatusBadge({ status, label, className }: { status: string; label?: string; className?: string }) {
  return (
    <span className={cn('inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset', STATUS_TONES[status] ?? 'bg-brand-50 text-brand-700 ring-brand-200', className)}>
      {label ?? statusLabel(status)}
    </span>
  );
}

export function Badge({ children, tone = 'slate', className }: { children: ReactNode; tone?: 'slate' | 'brand' | 'accent' | 'green' | 'red' | 'amber'; className?: string }) {
  const t = {
    slate: 'bg-slate-100 text-slate-700',
    brand: 'bg-brand-50 text-brand-700',
    accent: 'bg-accent-50 text-accent-700',
    green: 'bg-emerald-50 text-emerald-700',
    red: 'bg-red-50 text-red-700',
    amber: 'bg-amber-50 text-amber-800',
  };
  return <span className={cn('inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium', t[tone], className)}>{children}</span>;
}

// ── Feedback ───────────────────────────────────────────────

export function Spinner({ className, label = 'Loading…' }: { className?: string; label?: string }) {
  return (
    <div className={cn('flex items-center justify-center gap-2 py-12 text-sm text-slate-500', className)} role="status">
      <Loader2 className="size-5 animate-spin text-brand-600" aria-hidden />
      {label}
    </div>
  );
}

export function EmptyState({ title, description, action, icon }: { title: string; description?: string; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <div className="mb-3 grid size-12 place-items-center rounded-full bg-slate-100 text-slate-400">{icon ?? <Inbox className="size-6" />}</div>
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Alert({ tone = 'info', title, children, className }: { tone?: 'info' | 'error' | 'success' | 'warning'; title?: string; children?: ReactNode; className?: string }) {
  const t = {
    info: ['bg-brand-50 border-brand-200 text-brand-900', Info],
    error: ['bg-red-50 border-red-200 text-red-900', AlertCircle],
    success: ['bg-emerald-50 border-emerald-200 text-emerald-900', CheckCircle2],
    warning: ['bg-amber-50 border-amber-200 text-amber-900', AlertCircle],
  } as const;
  const [cls, Icon] = t[tone];
  return (
    <div className={cn('flex gap-3 rounded-lg border p-3 text-sm', cls, className)} role={tone === 'error' ? 'alert' : 'status'}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div>
        {title && <div className="font-semibold">{title}</div>}
        {children}
      </div>
    </div>
  );
}

export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  return (
    <div className="p-6">
      <Alert tone="error" title="Could not load this information">
        <p>{(error as Error)?.message ?? 'Please try again.'}</p>
        {retry && (
          <button onClick={retry} className="mt-2 font-semibold underline">
            Try again
          </button>
        )}
      </Alert>
    </div>
  );
}

// ── Table ──────────────────────────────────────────────────

export interface Column<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  className?: string;
  /** Hide on small screens. */
  hideSm?: boolean;
}

export function DataTable<T extends { id: string }>({ columns, rows, onRowClick, rowHref }: { columns: Column<T>[]; rows: T[]; onRowClick?: (r: T) => void; rowHref?: (r: T) => string }) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-slate-100 text-sm">
        <thead className="bg-slate-50/80">
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col" className={cn('px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-500', c.hideSm && 'hidden md:table-cell', c.className)}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {rows.map((r) => (
            <tr key={r.id} className={cn((onRowClick || rowHref) && 'cursor-pointer hover:bg-slate-50')} onClick={() => (onRowClick ? onRowClick(r) : rowHref ? (window.location.href = rowHref(r)) : undefined)}>
              {columns.map((c) => (
                <td key={c.key} className={cn('px-4 py-3 align-middle text-slate-700', c.hideSm && 'hidden md:table-cell', c.className)}>
                  {c.cell(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Pagination({ page, pages, total, onPage }: { page: number; pages: number; total: number; onPage: (p: number) => void }) {
  if (pages <= 1) return <div className="px-4 py-3 text-xs text-slate-500">{total} record{total === 1 ? '' : 's'}</div>;
  return (
    <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm">
      <span className="text-slate-500">
        Page {page} of {pages} · {total} records
      </span>
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
          <ChevronLeft className="size-4" />
        </Button>
        <Button size="sm" variant="secondary" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page">
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </div>
  );
}

// ── Modal ──────────────────────────────────────────────────

export function Modal({ open, onClose, title, children, footer, size = 'md' }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; size?: 'sm' | 'md' | 'lg' }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);
  if (!open) return null;
  const w = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-3xl' }[size];
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} className={cn('max-h-[92vh] w-full overflow-hidden rounded-t-2xl bg-white shadow-xl sm:rounded-2xl', w)} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="text-base font-semibold">{title}</h2>
          <button onClick={onClose} className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Close">
            <X className="size-5" />
          </button>
        </div>
        <div className="max-h-[70vh] overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

// ── Misc ───────────────────────────────────────────────────

export function DescriptionList({ items, cols = 2 }: { items: { label: string; value: ReactNode }[]; cols?: 1 | 2 | 3 }) {
  return (
    <dl className={cn('grid gap-x-6 gap-y-4', cols === 2 && 'sm:grid-cols-2', cols === 3 && 'sm:grid-cols-3')}>
      {items.map((i) => (
        <div key={i.label}>
          <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{i.label}</dt>
          <dd className="mt-0.5 text-sm text-slate-900">{i.value === '' || i.value == null ? '—' : i.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Tabs<T extends string>({ value, onChange, tabs }: { value: T; onChange: (v: T) => void; tabs: { value: T; label: string; count?: number }[] }) {
  return (
    <div className="flex gap-1 overflow-x-auto border-b border-slate-200">
      {tabs.map((t) => (
        <button
          key={t.value}
          onClick={() => onChange(t.value)}
          className={cn('-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium', value === t.value ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800')}
        >
          {t.label}
          {t.count !== undefined && <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 text-xs text-slate-600">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}
