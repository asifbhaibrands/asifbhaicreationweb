'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { syncCartAction, saveCartAction, syncWishlistAction, saveWishlistAction } from '@/app/(store)/_actions/cart-sync';
import type { CartQuote } from '@/lib/data/cart-quote';

export interface CartItem { variantId: string; quantity: number }
export interface Money { currency: string; locale: string; display: 'symbol' | 'code' | 'narrowSymbol' }

interface StoreCtx {
  money: Money;
  signedIn: boolean | null; // null = still checking
  userName: string | null;
  items: CartItem[];
  count: number;
  addItem: (variantId: string, qty?: number) => void;
  setQty: (variantId: string, qty: number) => void;
  removeItem: (variantId: string) => void;
  clearCart: () => void;
  coupon: string | null;
  setCoupon: (c: string | null) => void;
  quote: CartQuote | null;
  quoting: boolean;
  refreshQuote: () => void;
  drawerOpen: boolean;
  setDrawerOpen: (o: boolean) => void;
  wishlist: string[];
  toggleWish: (productId: string) => void;
  isWished: (productId: string) => boolean;
}

const Ctx = createContext<StoreCtx | null>(null);
export const useStore = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error('StoreProviders missing');
  return c;
};

const CART_KEY = 'abc_cart_v1';
const WISH_KEY = 'abc_wish_v1';
const COUPON_KEY = 'abc_coupon_v1';

function read<T>(key: string, fallback: T): T {
  try { const v = localStorage.getItem(key); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; }
}
function write(key: string, v: unknown) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private mode / quota: cart still works in memory */ }
}

export function StoreProviders({ money, children }: { money: Money; children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [coupon, setCouponState] = useState<string | null>(null);
  const [quote, setQuote] = useState<CartQuote | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [userName, setUserName] = useState<string | null>(null);
  const hydrated = useRef(false);
  const synced = useRef(false);

  // hydrate from localStorage, then resolve auth and merge with the saved cart/wishlist
  useEffect(() => {
    const localCart = read<CartItem[]>(CART_KEY, []);
    const localWish = read<string[]>(WISH_KEY, []);
    setItems(localCart);
    setWishlist(localWish);
    setCouponState(read<string | null>(COUPON_KEY, null));
    hydrated.current = true;
    (async () => {
      try {
        const me = await (await fetch('/api/cart/me', { cache: 'no-store' })).json();
        setSignedIn(!!me.signedIn);
        setUserName(me.name ?? null);
        if (me.signedIn) {
          const [c, w] = await Promise.all([syncCartAction(localCart), syncWishlistAction(localWish)]);
          if (c.ok) setItems(c.data);
          if (w.ok) setWishlist(w.data);
        }
      } catch { setSignedIn(false); }
      synced.current = true;
    })();
  }, []);

  // persist locally always; to the server for signed-in users (debounced)
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    if (!hydrated.current) return;
    write(CART_KEY, items);
    write(WISH_KEY, wishlist);
    if (signedIn && synced.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => { void saveCartAction(items); void saveWishlistAction(wishlist); }, 800);
    }
  }, [items, wishlist, signedIn]);
  useEffect(() => { if (hydrated.current) write(COUPON_KEY, coupon); }, [coupon]);

  // server-priced quote
  const quoteSeq = useRef(0);
  const refreshQuote = useCallback(() => {
    const seq = ++quoteSeq.current;
    if (!items.length) { setQuote(null); return; }
    setQuoting(true);
    fetch('/api/cart/price', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items, coupon }) })
      .then((r) => (r.ok ? r.json() : null))
      .then((q: CartQuote | null) => { if (seq === quoteSeq.current && q) setQuote(q); })
      .catch(() => {})
      .finally(() => { if (seq === quoteSeq.current) setQuoting(false); });
  }, [items, coupon]);
  useEffect(() => { if (hydrated.current) { const t = setTimeout(refreshQuote, 150); return () => clearTimeout(t); } }, [refreshQuote]);

  const addItem = useCallback((variantId: string, qty = 1) => {
    setItems((l) => {
      const ex = l.find((i) => i.variantId === variantId);
      if (ex) return l.map((i) => (i.variantId === variantId ? { ...i, quantity: Math.min(20, i.quantity + qty) } : i));
      return [...l, { variantId, quantity: Math.min(20, qty) }];
    });
    setDrawerOpen(true);
  }, []);
  const setQty = useCallback((variantId: string, qty: number) => {
    setItems((l) => (qty <= 0 ? l.filter((i) => i.variantId !== variantId) : l.map((i) => (i.variantId === variantId ? { ...i, quantity: Math.min(20, qty) } : i))));
  }, []);
  const removeItem = useCallback((variantId: string) => setItems((l) => l.filter((i) => i.variantId !== variantId)), []);
  const clearCart = useCallback(() => { setItems([]); setCouponState(null); setQuote(null); }, []);
  const toggleWish = useCallback((id: string) => setWishlist((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id])), []);

  const value = useMemo<StoreCtx>(() => ({
    money, signedIn, userName, items, count: items.reduce((s, i) => s + i.quantity, 0), addItem, setQty, removeItem, clearCart,
    coupon, setCoupon: setCouponState, quote, quoting, refreshQuote, drawerOpen, setDrawerOpen,
    wishlist, toggleWish, isWished: (id) => wishlist.includes(id),
  }), [money, signedIn, userName, items, addItem, setQty, removeItem, clearCart, coupon, quote, quoting, refreshQuote, drawerOpen, wishlist, toggleWish]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Price formatter bound to the store currency (client side). */
export function useMoney() {
  const { money } = useStore();
  return useCallback((n: number | string | null | undefined) => {
    try {
      return new Intl.NumberFormat(money.locale, { style: 'currency', currency: money.currency, currencyDisplay: money.display, minimumFractionDigits: 0, maximumFractionDigits: 2 })
        .format(Number(n ?? 0)).replace(/ /g, ' ');
    } catch { return `${money.currency} ${Number(n ?? 0).toLocaleString()}`; }
  }, [money]);
}
