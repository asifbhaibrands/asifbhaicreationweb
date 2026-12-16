'use client';
import { useEffect } from 'react';
import { useStore } from './providers';

/** Safety net: an order page means checkout succeeded, so make sure the bag is empty. */
export function ClearCartOnMount() {
  const { clearCart, items } = useStore();
  useEffect(() => { if (items.length) clearCart(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  return null;
}
