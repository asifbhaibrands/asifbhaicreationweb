'use client';
import { BannerForm, toLocalInput, type BannerFormData } from './banner-form';

export function BannerFormClient({ initial }: { initial: BannerFormData | null }) {
  const converted = initial ? { ...initial, starts_at: toLocalInput(initial.starts_at), ends_at: toLocalInput(initial.ends_at) } : null;
  return <BannerForm initial={converted} />;
}
