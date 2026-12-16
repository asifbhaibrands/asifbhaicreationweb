'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';

export interface AnnouncementMessage { text: string; url?: string }

export function AnnouncementBar({ messages }: { messages: AnnouncementMessage[] }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (messages.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setI((n) => (n + 1) % messages.length), 5000);
    return () => clearInterval(t);
  }, [messages.length]);
  if (!messages.length) return null;
  const m = messages[i % messages.length];
  return (
    <div className="bg-ink px-4 py-2.5 text-center text-[11px] uppercase tracking-widest2 text-paper" role="region" aria-label="Announcements">
      {m.url ? <Link href={m.url} className="hover:opacity-70">{m.text}</Link> : <span>{m.text}</span>}
    </div>
  );
}
