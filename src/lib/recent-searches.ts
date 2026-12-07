import { useSyncExternalStore } from 'react';
import { createLocalStore } from '@/lib/local-store';

// Pesquisas recentes: as últimas 5, guardadas só neste telemóvel/computador.

export type RecentSearch = { city?: string | undefined; checkin?: string | undefined; checkout?: string | undefined; guests?: number | undefined; maxPrice?: number | undefined };

const EMPTY: RecentSearch[] = [];

function clean(raw: unknown): RecentSearch | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const item: RecentSearch = {};
  if (typeof o['city'] === 'string' && o['city'].trim()) item.city = o['city'].trim();
  if (typeof o['checkin'] === 'string' && o['checkin']) item.checkin = o['checkin'];
  if (typeof o['checkout'] === 'string' && o['checkout']) item.checkout = o['checkout'];
  if (typeof o['guests'] === 'number' && Number.isFinite(o['guests']) && o['guests'] >= 1) item.guests = Math.round(o['guests']);
  if (typeof o['maxPrice'] === 'number' && Number.isFinite(o['maxPrice']) && o['maxPrice'] >= 500) item.maxPrice = Math.min(100000, Math.round(o['maxPrice']));
  return item.city || item.checkin || item.maxPrice ? item : null;
}

const store = createLocalStore<RecentSearch[]>('luvconect:pesquisas', EMPTY, (raw) =>
  Array.isArray(raw)
    ? raw.map(clean).filter((x): x is RecentSearch => x !== null).slice(0, 5)
    : EMPTY,
);

export function useRecentSearches(): RecentSearch[] {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
}

export function addRecentSearch(search: RecentSearch): void {
  const item = clean(search);
  if (!item) return;
  const key = JSON.stringify(item);
  const rest = store.getSnapshot().filter((x) => JSON.stringify(x) !== key);
  store.set([item, ...rest].slice(0, 5));
}

export function clearRecentSearches(): void {
  store.set(EMPTY);
}

function shortDate(iso: string): string {
  const d = new Date(iso + 'T00:00:00');
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('pt-MZ', { day: 'numeric', month: 'short' });
}

/** Ex.: "Maputo · 12 dez – 14 dez · 2 hóspedes" */
export function describeSearch(s: RecentSearch): string {
  const parts: string[] = [];
  if (s.city) parts.push(s.city);
  if (s.checkin && s.checkout) parts.push(shortDate(s.checkin) + ' – ' + shortDate(s.checkout));
  else if (s.checkin) parts.push('a partir de ' + shortDate(s.checkin));
  if (s.guests) parts.push(s.guests + (s.guests === 1 ? ' hóspede' : ' hóspedes'));
  if (s.maxPrice) parts.push('Até ' + new Intl.NumberFormat('pt-MZ').format(s.maxPrice) + ' MZN/noite');
  return parts.join(' · ');
}
