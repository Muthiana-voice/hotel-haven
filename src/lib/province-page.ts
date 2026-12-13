// Regras das páginas por província: endereços (slugs), filtros das abas e a garantia
// de que uma província nunca mostra hotéis de outra.
import { MOZAMBIQUE_PROVINCES } from '@/lib/provinces';
import { matchesPriceRange, normalizeText, type HotelView } from '@/lib/hotel-utils';

export type ProvinceName = (typeof MOZAMBIQUE_PROVINCES)[number];

/** Ex.: "Maputo Cidade" -> "maputo-cidade"; "Zambézia" -> "zambezia". */
export function provinceSlug(name: string): string {
  return normalizeText(name)
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Devolve o nome da província para um endereço, ou null se o endereço não existir. */
export function provinceFromSlug(slug: string | undefined): ProvinceName | null {
  if (!slug) return null;
  return MOZAMBIQUE_PROVINCES.find((province) => provinceSlug(province) === slug) ?? null;
}

/** Só os hotéis cuja província é exatamente a pedida. Nunca devolve hotéis de outra província. */
export function hotelsInProvince<T extends { province: string | null }>(hotels: readonly T[], province: string): T[] {
  return hotels.filter((hotel) => hotel.province === province);
}

export const PROVINCE_TABS = [
  { id: 'hoteis', label: 'Hotéis' },
  { id: 'perto', label: 'Perto de mim' },
  { id: 'pagar', label: 'Pagar no hotel' },
  { id: 'precos', label: 'Preços' },
  { id: 'comparar', label: 'Comparar' },
] as const;

export type ProvinceTab = (typeof PROVINCE_TABS)[number]['id'];
export const PROVINCE_TAB_IDS = ['hoteis', 'perto', 'pagar', 'precos', 'comparar'] as const satisfies readonly ProvinceTab[];

function byNumber<T>(get: (item: T) => number | null, direction: 1 | -1) {
  return (a: T, b: T) => {
    const x = get(a);
    const y = get(b);
    if (x === null && y === null) return 0;
    if (x === null) return 1;
    if (y === null) return -1;
    return (x - y) * direction;
  };
}

export type PriceLimits = { minPrice: number; maxPrice: number };

/** Hotéis de uma aba. Parte sempre de uma lista já limitada à província. */
export function hotelsForTab(hotels: readonly HotelView[], tab: ProvinceTab, limits: PriceLimits): HotelView[] {
  const list = [...hotels];
  switch (tab) {
    case 'pagar':
      return list.filter((hotel) => hotel.payAtHotel).sort(byNumber((hotel) => hotel.rating, -1));
    case 'precos':
      return list
        .filter((hotel) => matchesPriceRange(hotel.prices, limits.minPrice, limits.maxPrice))
        .sort(byNumber((hotel) => hotel.minPrice, 1));
    case 'perto':
      return list.sort(byNumber((hotel) => hotel.distanceKm, 1));
    default:
      return list.sort(byNumber((hotel) => hotel.rating, -1));
  }
}

/** Converte o texto de um campo de preço em número inteiro (0 = sem limite). */
export function parsePriceInput(value: string): number {
  const digits = value.replace(/[^0-9]/g, '');
  if (!digits) return 0;
  const parsed = Number.parseInt(digits, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}
