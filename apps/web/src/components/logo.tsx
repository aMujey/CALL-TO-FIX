import { cn } from '@/lib/format';

/** CALL TO FIX wordmark: a phone handset crossed with a wrench. */
export function Logo({ className, light }: { className?: string; light?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <svg viewBox="0 0 40 40" className="size-9 shrink-0" aria-hidden>
        <rect width="40" height="40" rx="10" className="fill-brand-700" />
        <path d="M13 11c1.2-.9 2.9-.6 3.7.6l1.6 2.4c.7 1 .5 2.4-.4 3.2l-1.3 1.1a11 11 0 0 0 5.1 5.1l1.1-1.3c.8-.9 2.2-1.1 3.2-.4l2.4 1.6c1.2.8 1.5 2.5.6 3.7l-.9 1.2c-1.3 1.7-3.6 2.4-5.6 1.6A19 19 0 0 1 11.2 18.6c-.8-2-.1-4.3 1.6-5.6z" className="fill-white" />
        <path d="M27.5 9.5a4.5 4.5 0 0 0-5.6 5.8l-1.4 1.4 2.8 2.8 1.4-1.4a4.5 4.5 0 0 0 5.8-5.6l-2.4 2.4-2.1-.7-.7-2.1z" className="fill-accent-500" />
      </svg>
      <span className={cn('text-lg font-extrabold leading-none tracking-tight', light ? 'text-white' : 'text-brand-900')}>
        CALL <span className="text-accent-500">TO</span> FIX
      </span>
    </span>
  );
}
