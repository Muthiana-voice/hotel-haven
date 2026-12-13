import { describe, expect, it } from 'vitest';
import { MOZAMBIQUE_PROVINCES } from '@/lib/provinces';
import type { HotelView } from '@/lib/hotel-utils';
import { hotelsForTab, hotelsInProvince, parsePriceInput, provinceFromSlug, provinceSlug } from '@/lib/province-page';

function hotel(id: string, province: string | null, extra: Partial<HotelView> = {}): HotelView {
  return {
    id,
    name: 'Hotel ' + id,
    city: 'Cidade',
    province,
    address: null,
    description: null,
    image_url: null,
    latitude: null,
    longitude: null,
    rating: 4,
    minPrice: 3000,
    prices: [3000, 5000],
    roomPrices: [],
    breakfast: false,
    amenities: [],
    payAtHotel: true,
    distanceKm: null,
    ...extra,
  };
}

describe('endereços das províncias', () => {
  it('cada uma das 11 províncias tem um endereço único e legível', () => {
    const slugs = MOZAMBIQUE_PROVINCES.map(provinceSlug);
    expect(new Set(slugs).size).toBe(11);
    expect(slugs).toContain('maputo-cidade');
    expect(slugs).toContain('maputo-provincia');
    expect(slugs).toContain('zambezia');
    expect(slugs).toContain('cabo-delgado');
  });

  it('o endereço devolve a província certa e um endereço inválido devolve null', () => {
    expect(provinceFromSlug('maputo-cidade')).toBe('Maputo Cidade');
    expect(provinceFromSlug('maputo-provincia')).toBe('Maputo Província');
    expect(provinceFromSlug('maputo')).toBeNull();
    expect(provinceFromSlug('nao-existe')).toBeNull();
    expect(provinceFromSlug(undefined)).toBeNull();
  });

  it('todos os endereços voltam ao nome original', () => {
    for (const province of MOZAMBIQUE_PROVINCES) {
      expect(provinceFromSlug(provinceSlug(province))).toBe(province);
    }
  });
});

describe('uma página provincial nunca mostra hotéis de outra província', () => {
  const all = [
    hotel('1', 'Gaza'),
    hotel('2', 'Maputo Cidade'),
    hotel('3', 'Maputo Província'),
    hotel('4', 'Gaza'),
    hotel('5', null),
  ];

  it('filtra pelo nome exato da província', () => {
    expect(hotelsInProvince(all, 'Gaza').map((h) => h.id)).toEqual(['1', '4']);
    expect(hotelsInProvince(all, 'Maputo Cidade').map((h) => h.id)).toEqual(['2']);
    expect(hotelsInProvince(all, 'Maputo Província').map((h) => h.id)).toEqual(['3']);
  });

  it('as duas Maputo não se misturam e hotéis sem província não aparecem em nenhuma', () => {
    for (const province of MOZAMBIQUE_PROVINCES) {
      expect(hotelsInProvince(all, province).every((h) => h.province === province)).toBe(true);
    }
    expect(MOZAMBIQUE_PROVINCES.flatMap((p) => hotelsInProvince(all, p)).some((h) => h.id === '5')).toBe(false);
  });

  it('as abas só reordenam ou filtram dentro da lista da província', () => {
    const gaza = hotelsInProvince(all, 'Gaza');
    const limits = { minPrice: 0, maxPrice: 0 };
    for (const tab of ['hoteis', 'perto', 'pagar', 'precos', 'comparar'] as const) {
      expect(hotelsForTab(gaza, tab, limits).every((h) => h.province === 'Gaza')).toBe(true);
    }
  });
});

describe('abas', () => {
  const list = [
    hotel('a', 'Gaza', { payAtHotel: true, prices: [2000], minPrice: 2000, rating: 3 }),
    hotel('b', 'Gaza', { payAtHotel: false, prices: [9000], minPrice: 9000, rating: 5 }),
    hotel('c', 'Gaza', { payAtHotel: true, prices: [4000, 6000], minPrice: 4000, rating: 4, distanceKm: 3 }),
  ];

  it('"Pagar no hotel" mostra só hotéis com essa modalidade', () => {
    expect(hotelsForTab(list, 'pagar', { minPrice: 0, maxPrice: 0 }).map((h) => h.id)).toEqual(['c', 'a']);
  });

  it('"Preços" filtra por mínimo e máximo e ordena do mais barato', () => {
    expect(hotelsForTab(list, 'precos', { minPrice: 3000, maxPrice: 7000 }).map((h) => h.id)).toEqual(['c']);
    expect(hotelsForTab(list, 'precos', { minPrice: 0, maxPrice: 0 }).map((h) => h.id)).toEqual(['a', 'c', 'b']);
    expect(hotelsForTab(list, 'precos', { minPrice: 8000, maxPrice: 0 }).map((h) => h.id)).toEqual(['b']);
  });

  it('"Perto de mim" ordena por distância e deixa os sem distância no fim', () => {
    expect(hotelsForTab(list, 'perto', { minPrice: 0, maxPrice: 0 })[0]?.id).toBe('c');
  });

  it('lê o texto dos campos de preço', () => {
    expect(parsePriceInput('')).toBe(0);
    expect(parsePriceInput('3.500')).toBe(3500);
    expect(parsePriceInput('abc')).toBe(0);
  });
});
