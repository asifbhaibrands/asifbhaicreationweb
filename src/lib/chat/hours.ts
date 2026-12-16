/** Pure helpers for support-hours logic (no server-only imports so they are testable). */
export type DayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
export const DAY_KEYS: DayKey[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
export type SupportHours = Record<DayKey, { open: string; close: string; closed: boolean }>;

const toMinutes = (hhmm: string) => {
  const [h, m] = (hhmm || '0:0').split(':').map((n) => parseInt(n, 10));
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
};

/** Is live support inside configured hours right now, in the support timezone? */
export function isWithinSupportHours(hours: Partial<SupportHours> | null | undefined, timeZone: string, now = new Date()): boolean {
  if (!hours) return false;
  let weekday = 'mon';
  let minutes = 0;
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
    weekday = (parts.find((p) => p.type === 'weekday')?.value ?? 'Mon').slice(0, 3).toLowerCase();
    const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
    const m = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
    minutes = h * 60 + m;
  } catch {
    return false;
  }
  const day = hours[weekday as DayKey];
  if (!day || day.closed) return false;
  const open = toMinutes(day.open);
  const close = toMinutes(day.close);
  if (close === open) return false;
  return close > open ? minutes >= open && minutes < close : minutes >= open || minutes < close; // overnight window
}
