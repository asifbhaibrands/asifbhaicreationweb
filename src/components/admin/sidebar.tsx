'use client';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useState, useEffect, type ReactNode } from 'react';
import { Icon } from './icons';
import { cn } from '@/lib/format';

export interface SidebarItem { href: string; label: string; icon: string; section: string }

export function AdminShell({ items, user, notifications, signOut, children }: {
  items: SidebarItem[]; user: { name: string; role: string }; notifications?: ReactNode; signOut: ReactNode; children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);

  const sections = items.reduce<Record<string, SidebarItem[]>>((acc, i) => ((acc[i.section] ??= []).push(i), acc), {});
  const isActive = (href: string) => (href === '/admin' ? pathname === '/admin' : pathname === href || pathname.startsWith(href + '/'));

  const nav = (
    <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Admin">
      {Object.entries(sections).map(([section, list]) => (
        <div key={section} className="mb-5">
          <p className="mb-1.5 px-3 text-[10px] uppercase tracking-widest2 text-stone-400">{section}</p>
          <ul className="space-y-0.5">
            {list.map((i) => (
              <li key={i.href}>
                <Link
                  href={i.href}
                  aria-current={isActive(i.href) ? 'page' : undefined}
                  className={cn('flex items-center gap-3 rounded-md px-3 py-2 text-sm transition', isActive(i.href) ? 'bg-ink text-paper' : 'text-stone-600 hover:bg-stone-100 hover:text-ink')}
                >
                  <Icon name={i.icon} /> {i.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-dvh bg-stone-50">
      {/* desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-stone-200 bg-paper lg:flex">
        <div className="border-b border-stone-200 px-5 py-4">
          <Link href="/admin" aria-label="Admin home"><Image src="/brand/logo-565.png" alt="Asif Bhai Creation" width={565} height={295} className="h-12 w-auto" priority /></Link>
        </div>
        {nav}
        <div className="border-t border-stone-200 p-3 text-xs">
          <Link href="/" target="_blank" className="flex items-center gap-2 rounded-md px-3 py-2 text-stone-600 hover:bg-stone-100"><Icon name="external" width={16} height={16} /> View storefront</Link>
        </div>
      </aside>

      {/* mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-ink/50" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] animate-slide-left flex-col bg-paper">
            <div className="flex items-center justify-between border-b border-stone-200 px-5 py-3">
              <Image src="/brand/logo-565.png" alt="Asif Bhai Creation" width={565} height={295} className="h-10 w-auto" />
              <button onClick={() => setOpen(false)} aria-label="Close menu" className="p-2"><Icon name="x" /></button>
            </div>
            {nav}
          </aside>
        </div>
      )}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-stone-200 bg-paper/95 px-4 backdrop-blur sm:px-6">
          <button onClick={() => setOpen(true)} className="-ml-2 p-2 lg:hidden" aria-label="Open menu"><Icon name="menu" /></button>
          <div className="hidden lg:block" />
          <div className="flex items-center gap-2 sm:gap-4">
            {notifications}
            <div className="hidden text-right leading-tight sm:block">
              <p className="text-sm font-medium">{user.name}</p>
              <p className="text-[11px] uppercase tracking-wider2 text-stone-500">{user.role}</p>
            </div>
            {signOut}
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
