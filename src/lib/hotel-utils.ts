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

/** Número de noites entre duas datas AAAA-MM-DD. Devolve 0 se faltar uma data ou se forem inválidas. */
export function nightsBetween(checkin?: string, checkout?: string): number {
  if (!checkin || !checkout) return 0;
  const nights = Math.round((Date.parse(checkout) - Date.parse(checkin)) / 86400000);
  return Number.isFinite(nights) && nights >= 1 ? nights : 0;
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
  /** Preços de todos os quartos, por ordem crescente. */
  prices: number[];
  /** Relação entre identificador do quarto e preço, para filtrar apenas quartos disponíveis. */
  roomPrices: { id: string; price: number | null }[];
  breakfast: boolean;
  /** Comodidades de todos os quartos, sem repetições. */
  amenities: string[];
  payAtHotel: boolean;
  distanceKm: number | null;
};

/** Comodidades que se podem filtrar. `match` é comparado sem acentos nem maiúsculas. */
export const AMENITY_FILTERS = [
  { id: 'wifi', label: 'Wi-Fi', match: ['wifi', 'wi-fi'] },
  { id: 'ar', label: 'Ar condicionado', match: ['ar condicionado', 'climatiza'] },
  { id: 'pequeno', label: 'Pequeno-almoço', match: ['pequeno'] },
  { id: 'piscina', label: 'Piscina', match: ['piscina'] },
  { id: 'estacionamento', label: 'Estacionamento', match: ['estacion', 'parque'] },
] as const;

export function hasAmenity(h: Pick<HotelView, 'amenities'>, id: string): boolean {
  const filter = AMENITY_FILTERS.find((a) => a.id === id);
  if (!filter) return false;
  return h.amenities.some((amenity) => {
    const text = normalizeText(amenity);
    return filter.match.some((m) => text.includes(m));
  });
}

/** Linha da tabela hotels com os quartos embutidos (o que hotelsQuery devolve). */
export type HotelListRow = Tables<'hotels'> & {
  rooms?: Pick<Tables<'rooms'>, 'id' | 'price_per_night' | 'amenities'>[] | null;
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
  const roomPrices = rooms.map((r) => ({ id: String(r.id), price: num(r.price_per_night) }));
  const latitude = num(h.latitude);
  const longitude = num(h.longitude);
  const hasCoords = latitude !== null && longitude !== null;
  const amenities = Array.from(new Set(rooms.flatMap((r) => (Array.isArray(r.amenities) ? r.amenities.map((a) => String(a).trim()) : [])).filter(Boolean)));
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
    prices: [...prices].sort((a, b) => a - b),
    roomPrices,
    breakfast: amenities.some((a) => normalizeText(a).includes('pequeno')),
    amenities,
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

/** Preços dos quartos livres no período pesquisado, por ordem crescente. */
export function getAvailableRoomPrices(roomPrices: readonly { id: string; price: number | null }[], availableRoomIds: readonly string[]): number[] {
  const availableIds = new Set(availableRoomIds);
  return roomPrices
    .filter((room) => availableIds.has(room.id))
    .map((room) => room.price)
    .filter((price): price is number => price !== null && Number.isFinite(price))
    .sort((a, b) => a - b);
}

/** Verifica se pelo menos um quarto tem preço dentro dos limites inclusivos. Zero significa sem limite. */
export function matchesPriceRange(prices: number[], min: number, max: number): boolean {
  if (min === 0 && max === 0) return true;
  return prices.some((price) => (min === 0 || price >= min) && (max === 0 || price <= max));
}
