'use client';
import { useEffect, useState, type ReactNode } from 'react';

/**
 * Maintenance mode. Orders are blocked in the database regardless (place_order raises STORE_UNAVAILABLE).
 * This overlay hides the storefront from the public; owner/staff are detected through /api/cart/me and see the normal site.
 * (Kept client-side so storefront pages stay statically cacheable.)
 */
export function MaintenanceGate({ enabled, brand, message, children }: { enabled: boolean; brand: string; message?: string; children: ReactNode }) {
  const [staff, setStaff] = useState<boolean | null>(enabled ? null : true);
  useEffect(() => {
    if (!enabled) return;
    fetch('/api/cart/me', { cache: 'no-store' }).then((r) => r.json()).then((m) => setStaff(m.role === 'owner' || m.role === 'staff')).catch(() => setStaff(false));
  }, [enabled]);
  if (!enabled || staff) {
    return (
      <>
        {enabled && staff && <p className="bg-amber-100 px-4 py-2 text-center text-xs text-amber-900">Maintenance mode is ON - only staff can see the store.</p>}
        {children}
      </>
    );
  }
  return (
    <div className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-paper px-6 text-center">
      <h1 className="font-display text-4xl sm:text-5xl">{brand}</h1>
      <p className="mt-5 max-w-md text-sm text-stone-600">{message || 'We are making a few improvements and will be back shortly. Thank you for your patience.'}</p>
    </div>
  );
}
