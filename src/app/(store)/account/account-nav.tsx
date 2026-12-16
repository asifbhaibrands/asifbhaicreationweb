'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [['/account', 'Profile'], ['/account/orders', 'Orders'], ['/account/addresses', 'Addresses'], ['/wishlist', 'Wishlist']] as const;
export function AccountNav() {
  const p = usePathname();
  return (
    <nav aria-label="Account" className="flex gap-5 overflow-x-auto text-[12px] uppercase tracking-wider2 lg:flex-col lg:gap-3">
      {LINKS.map(([href, label]) => {
        const active = href === '/account' ? p === href : p.startsWith(href);
        return <Link key={href} href={href} aria-current={active ? 'page' : undefined} className={`whitespace-nowrap pb-1 ${active ? 'border-b border-ink text-ink' : 'text-stone-500 hover:text-ink'}`}>{label}</Link>;
      })}
    </nav>
  );
}
