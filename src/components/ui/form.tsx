import { forwardRef, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/lib/format';

export function Field({ label, htmlFor, error, hint, required, children, className }: {
  label?: string; htmlFor?: string; error?: string | string[]; hint?: string; required?: boolean; children: ReactNode; className?: string;
}) {
  const err = Array.isArray(error) ? error[0] : error;
  return (
    <div className={className}>
      {label && (
        <label htmlFor={htmlFor} className="field-label">
          {label}{required && <span aria-hidden className="text-danger"> *</span>}
        </label>
      )}
      {children}
      {err ? <p className="field-error" role="alert">{err}</p> : hint ? <p className="field-hint">{hint}</p> : null}
    </div>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...p }, ref) {
  return <input ref={ref} className={cn('field-input', className)} {...p} />;
});
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, rows = 4, ...p }, ref) {
  return <textarea ref={ref} rows={rows} className={cn('field-input resize-y', className)} {...p} />;
});
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, children, ...p }, ref) {
  return <select ref={ref} className={cn('field-input appearance-none bg-[url("data:image/svg+xml;utf8,<svg xmlns=%27http://www.w3.org/2000/svg%27 width=%2712%27 height=%277%27 fill=%27none%27 stroke=%27%230a0a0a%27><path d=%27M1 1l5 5 5-5%27/></svg>")] bg-[length:12px] bg-[right_14px_center] bg-no-repeat pr-9', className)} {...p}>{children}</select>;
});

export function Checkbox({ label, className, ...p }: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode }) {
  return (
    <label className={cn('flex cursor-pointer items-start gap-2.5 text-sm', className)}>
      <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-ink" {...p} />
      <span>{label}</span>
    </label>
  );
}

export function Switch({ checked, onChange, label, disabled, name }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean; name?: string }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-3 text-sm">
      <button
        type="button" role="switch" aria-checked={checked} disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn('relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-40', checked ? 'bg-ink' : 'bg-stone-300')}
      >
        <span className={cn('absolute top-0.5 h-5 w-5 rounded-full bg-paper transition-all', checked ? 'left-[22px]' : 'left-0.5')} />
      </button>
      {name && <input type="hidden" name={name} value={checked ? 'true' : 'false'} />}
      <span>{label}</span>
    </label>
  );
}
