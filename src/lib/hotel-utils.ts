// Funções partilhadas pela página inicial, mapa e comparador.
import type { Tables } from '@/integrations/supabase/types';

export { formatRating } from '@/lib/format';

/** Escala das notas dos hotéis: de 0 a 5. */
export const RATING_MAX = 5;
/** Opções do filtro "Nota" (nota mínima), dentro da escala 0 a 5. */
export const RATING_FILTER_STEPS = [4, 4.5, 4.8] as const;

/** Limite da detecção automática: acima disto não se filtra por cidade. */
export const MAX_AUTO_DISTANCE_KM = 100;
/** Raio do filtro "Perto de si". */
export const NEARBY_KM = 50;

export function haversineKm(a: [number, number], b: [number, number]): number {
  const rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad;
  const dLon = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/** Minúsculas e sem acentos, para pesquisas tolerantes. */
export function normalizeText(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/**
 * Junta as partes de uma morada sem repetir o que já foi dito, ignorando maiúsculas e acentos.
 * Ex.: ['Av. Marginal, Vilankulo, Inhambane', 'vilankulo'] -> 'Av. Marginal, Vilankulo, Inhambane'
 */
export function joinAddress(parts: ReadonlyArray<string | null | undefined>): string {
  let kept: { text: string; key: string }[] = [];
  for (const raw of parts) {
    const text = (raw ?? '').trim();
    if (!text) continue;
    const key = normalizeText(text);
    if (kept.some((k) => k.key.includes(key))) continue;
    // O novo texto já contém partes anteriores: ficam só no novo.
    kept = kept.filter((k) => !key.includes(k.key));
    kept.push({ text, key });
  }
  return kept.map((k) => k.text).join(', ');
}

export type HotelView = {
  id: string;
  name: string;
  city: string;
  province: string | null;
  address: string | null;
  description: string | null;
  image_url: string | null;
  latitude: number | null;
  longitude: number | null;
  rating: number;
  minPrice: number | null;
  breakfast: boolean;
  payAtHotel: boolean;
  distanceKm: number | null;
};

/** Linha da tabela hotels com os quartos embutidos (o que hotelsQuery devolve). */
export type HotelListRow = Tables<'hotels'> & {
  rooms?: Pick<Tables<'rooms'>, 'price_per_night' | 'amenities'>[] | null;
};

function num(value: unknown): number | null {
  if (value == null) return null;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

/** Converte uma linha da tabela hotels (com rooms) no formato usado pelos ecrãs. */
export function toHotelView(h: HotelListRow, position: [number, number] | null): HotelView {
  const rooms = Array.isArray(h.rooms) ? h.rooms : [];
  const prices = rooms.map((r) => num(r.price_per_night)).filter((p): p is number => p !== null);
  const latitude = num(h.latitude);
  const longitude = num(h.longitude);
  const hasCoords = latitude !== null && longitude !== null;
  return {
    id: String(h.id),
    name: String(h.name ?? ''),
    city: String(h.city ?? ''),
    province: h.province ?? null,
    address: h.address ?? null,
    description: h.description ?? null,
    image_url: h.image_url ?? null,
    latitude,
    longitude,
    rating: num(h.rating) ?? 0,
    minPrice: prices.length > 0 ? Math.min(...prices) : null,
    breakfast: rooms.some((r) => Array.isArray(r.amenities) && r.amenities.some((a) => normalizeText(String(a)).includes('pequeno'))),
    // Campo pay_at_hotel da base: só os hotéis marcados aceitam pagamento no hotel.
    payAtHotel: h.pay_at_hotel !== false,
    distanceKm: position && hasCoords ? haversineKm(position, [latitude, longitude]) : null,
  };
}

export function isBeach(h: HotelView): boolean {
  return /praia|beach|costa|oceano/.test(normalizeText([h.name, h.description ?? '', h.city].join(' ')));
}

export function formatKm(km: number | null | undefined): string | null {
  if (km == null || !Number.isFinite(km)) return null;
  const text = km < 10 ? km.toFixed(1) : String(Math.round(km));
  return text.replace('.', ',') + ' km';
}

export function formatDuration(minutes: number): string {
  const total = Math.max(1, Math.round(minutes));
  if (total < 60) return total + ' min';
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m === 0 ? h + ' h' : h + ' h ' + m + ' min';
}
