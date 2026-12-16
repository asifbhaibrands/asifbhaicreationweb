'use client';
import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/ui/toast';
import { toggleBannerAction } from '@/app/admin/(panel)/banners/actions';

export function BannerToggle({ id, active }: { id: string; active: boolean }) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useTransition();
  return (
    <button className="btn-ghost btn-sm" disabled={pending} onClick={() => start(async () => {
      const r = await toggleBannerAction(id, !active);
      toast(r.ok ? (active ? 'Banner deactivated' : 'Banner activated') : r.error, r.ok ? 'success' : 'error');
      if (r.ok) router.refresh();
    })}>{active ? 'Deactivate' : 'Activate'}</button>
  );
}
