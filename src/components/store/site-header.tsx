'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { SmartImage } from '@/components/ui/smart-image';
import { useStore } from './providers';

export interface NavCategory { id: string; name: string; slug: string; parent_id: string | null }
export interface NavCollection { name: string; slug: string }

const I = ({ d, label }: { d: string; label?: string }) => (
  <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden={!label} aria-label={label}><path d={d} /></svg>
);

export function SiteHeader({ logoUrl, brand, categories, collections }: { logoUrl: string; brand: string; categories: NavCategory[]; collections: NavCollection[] }) {
  const { count, setDrawerOpen, wishlist, signedIn } = useStore();
  const [menu, setMenu] = useState(false);
  const [mega, setMega] = useState(false);
  const [search, setSearch] = useState(false);
  const [q, setQ] = useState('');
  const pathname = usePathname();
  const router = useRouter();
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => { setMenu(false); setMega(false); setSearch(false); }, [pathname]);
  useEffect(() => { if (search) searchRef.current?.focus(); }, [search]);
  useEffect(() => {
    document.body.style.overflow = menu || search ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [menu, search]);

  const top = categories.filter((c) => !c.parent_id);
  const childrenOf = (id: string) => categories.filter((c) => c.parent_id === id);

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    const term = q.trim();
    if (term) router.push(`/search?q=${encodeURIComponent(term)}`);
  }

  return (
    <header className="sticky top-0 z-40 border-b border-stone-200 bg-paper" onMouseLeave={() => setMega(false)}>
      <div className="container-page grid h-16 grid-cols-[1fr_auto_1fr] items-center sm:h-[72px]">
        <div className="flex items-center gap-5">
          <button className="-ml-2 p-2 lg:hidden" onClick={() => setMenu(true)} aria-label="Open menu" aria-expanded={menu}><I d="M4 7h16M4 12h16M4 17h16" /></button>
          <nav className="hidden items-center gap-6 lg:flex" aria-label="Primary">
            <Link href="/new-arrivals" className="nav-link">New in</Link>
            <button className="nav-link" aria-expanded={mega} aria-haspopup="true" onMouseEnter={() => setMega(true)} onFocus={() => setMega(true)} onClick={() => setMega((m) => !m)}>Shop</button>
            <Link href="/collections" className="nav-link">Collections</Link>
            <Link href="/best-sellers" className="nav-link">Best sellers</Link>
          </nav>
        </div>

        <Link href="/" aria-label={`${brand} - home`} className="block">
          <SmartImage src={logoUrl} alt={brand} width={565} height={295} sizes="120px" className="h-11 w-auto sm:h-[52px]" />
        </Link>

        <div className="flex items-center justify-end gap-1 sm:gap-3">
          <button className="p-2 hover:opacity-60" onClick={() => setSearch(true)} aria-label="Search"><I d="M11 18a7 7 0 100-14 7 7 0 000 14zM21 21l-4.5-4.5" /></button>
          <Link className="hidden p-2 hover:opacity-60 sm:block" href={signedIn ? '/account' : '/login'} aria-label={signedIn ? 'My account' : 'Sign in'}><I d="M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0" /></Link>
          <Link className="relative p-2 hover:opacity-60" href="/wishlist" aria-label={`Wishlist, ${wishlist.length} items`}>
            <I d="M12 20.5s-7.5-4.6-9-9.2C2 8 4 5 7 5c2 0 3.5 1.2 5 3 1.5-1.8 3-3 5-3 3 0 5 3 4 6.3-1.5 4.6-9 9.2-9 9.2z" />
            {wishlist.length > 0 && <span className="absolute -right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-ink px-1 text-[10px] text-paper">{wishlist.length}</span>}
          </Link>
          <button className="relative p-2 hover:opacity-60" onClick={() => setDrawerOpen(true)} aria-label={`Shopping bag, ${count} items`}>
            <I d="M5 8h14l-1 12H6L5 8zM9 8a3 3 0 016 0" />
            {count > 0 && <span className="absolute -right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-ink px-1 text-[10px] text-paper">{count}</span>}
          </button>
        </div>
      </div>

      {/* desktop mega menu */}
      {mega && (
        <div className="absolute inset-x-0 top-full hidden border-b border-stone-200 bg-paper lg:block" onMouseEnter={() => setMega(true)}>
          <div className="container-page grid grid-cols-4 gap-10 py-10">
            <div>
              <p className="eyebrow mb-4">Shop</p>
              <ul className="space-y-2.5 text-sm">
                <li><Link href="/shop" className="link-underline">All products</Link></li>
                <li><Link href="/new-arrivals" className="link-underline">New arrivals</Link></li>
                <li><Link href="/best-sellers" className="link-underline">Best sellers</Link></li>
              </ul>
            </div>
            <div className="col-span-2 grid grid-cols-2 gap-10">
              {top.length === 0 && <p className="text-sm text-stone-500">Categories will appear here.</p>}
              {top.map((c) => (
                <div key={c.id}>
                  <Link href={`/category/${c.slug}`} className="eyebrow !text-ink link-underline">{c.name}</Link>
                  <ul className="mt-3 space-y-2 text-sm">
                    {childrenOf(c.id).map((s) => <li key={s.id}><Link href={`/category/${s.slug}`} className="link-underline">{s.name}</Link></li>)}
                  </ul>
                </div>
              ))}
            </div>
            <div>
              <p className="eyebrow mb-4">Collections</p>
              <ul className="space-y-2.5 text-sm">
                {collections.slice(0, 8).map((c) => <li key={c.slug}><Link href={`/collection/${c.slug}`} className="link-underline">{c.name}</Link></li>)}
                <li><Link href="/collections" className="text-stone-500 link-underline">View all</Link></li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* mobile menu */}
      {menu && (
        <div className="fixed inset-0 z-[70] lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setMenu(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[88%] max-w-sm animate-slide-left flex-col bg-paper">
            <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4">
              <span className="eyebrow !text-ink">Menu</span>
              <button onClick={() => setMenu(false)} aria-label="Close menu" className="p-1 text-2xl leading-none">×</button>
            </div>
            <nav className="flex-1 overflow-y-auto px-5 py-6" aria-label="Mobile">
              <ul className="space-y-5 text-[15px] uppercase tracking-wider2">
                <li><Link href="/new-arrivals">New in</Link></li>
                <li><Link href="/shop">Shop all</Link></li>
                {top.map((c) => (
                  <li key={c.id}>
                    <Link href={`/category/${c.slug}`}>{c.name}</Link>
                    {childrenOf(c.id).length > 0 && (
                      <ul className="mt-3 space-y-3 border-l border-stone-200 pl-4 text-[13px] normal-case tracking-normal text-stone-600">
                        {childrenOf(c.id).map((s) => <li key={s.id}><Link href={`/category/${s.slug}`}>{s.name}</Link></li>)}
                      </ul>
                    )}
                  </li>
                ))}
                <li><Link href="/collections">Collections</Link></li>
                <li><Link href="/best-sellers">Best sellers</Link></li>
              </ul>
              <div className="mt-10 space-y-3 border-t border-stone-200 pt-6 text-sm">
                <Link className="block" href={signedIn ? '/account' : '/login'}>{signedIn ? 'My account' : 'Sign in / Register'}</Link>
                <Link className="block" href="/track">Track an order</Link>
                <Link className="block" href="/contact">Contact</Link>
              </div>
            </nav>
          </div>
        </div>
      )}

      {/* search overlay */}
      {search && (
        <div className="fixed inset-0 z-[75] bg-paper" role="dialog" aria-modal="true" aria-label="Search">
          <div className="container-page flex h-16 items-center justify-end sm:h-[72px]">
            <button onClick={() => setSearch(false)} aria-label="Close search" className="p-2 text-3xl leading-none">×</button>
          </div>
          <div className="container-page max-w-3xl pt-10">
            <form onSubmit={submitSearch} role="search">
              <label htmlFor="site-search" className="sr-only">Search products</label>
              <input id="site-search" ref={searchRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products" autoComplete="off"
                className="w-full border-b border-ink bg-transparent pb-4 font-display text-3xl outline-none placeholder:text-stone-300 sm:text-5xl" />
              <button className="btn-primary mt-8">Search</button>
            </form>
            {top.length > 0 && (
              <div className="mt-14">
                <p className="eyebrow mb-4">Popular categories</p>
                <ul className="flex flex-wrap gap-2">
                  {top.slice(0, 8).map((c) => <li key={c.id}><Link href={`/category/${c.slug}`} className="inline-block border border-stone-300 px-4 py-2 text-[12px] uppercase tracking-wider2 hover:border-ink">{c.name}</Link></li>)}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
