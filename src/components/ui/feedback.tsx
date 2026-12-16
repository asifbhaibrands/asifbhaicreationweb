import type { ReactNode } from 'react';
import { cn } from '@/lib/format';

const TONES = {
  neutral: 'bg-stone-100 text-stone-600 border-stone-200',
  success: 'bg-green-50 text-success border-green-200',
  warning: 'bg-amber-50 text-amber-800 border-amber-200',
  danger: 'bg-red-50 text-danger border-red-200',
  info: 'bg-blue-50 text-blue-800 border-blue-200',
  dark: 'bg-ink text-paper border-ink',
} as const;
export type Tone = keyof typeof TONES;

export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cn('inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium capitalize', TONES[tone], className)}>{children}</span>;
}

export const orderStatusTone = (s: string): Tone =>
  ({ pending: 'warning', confirmed: 'info', processing: 'info', shipped: 'info', delivered: 'success', cancelled: 'danger' } as Record<string, Tone>)[s] ?? 'neutral';
export const paymentStatusTone = (s: string): Tone =>
  ({ pending: 'warning', paid: 'success', failed: 'danger', refunded: 'neutral' } as Record<string, Tone>)[s] ?? 'neutral';

export function Spinner({ className }: { className?: string }) {
  return <span className={cn('inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent', className)} role="status" aria-label="Loading" />;
}

export function EmptyState({ title, body, action, className }: { title: string; body?: string; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-16 text-center', className)}>
      <p className="font-display text-xl">{title}</p>
      {body && <p className="mt-2 max-w-sm text-sm text-stone-500">{body}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function Alert({ tone = 'info', children, className }: { tone?: 'info' | 'success' | 'warning' | 'danger'; children: ReactNode; className?: string }) {
  return <div role={tone === 'danger' ? 'alert' : 'status'} className={cn('rounded border px-4 py-3 text-sm', TONES[tone], className)}>{children}</div>;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse bg-stone-100', className)} />;
}
