import { describe, expect, it } from 'vitest';
import { formatRating } from './format';
import { optimizeImageUrl } from './images';
import { RATING_FILTER_STEPS, RATING_MAX, joinAddress, toHotelView, type HotelListRow } from './hotel-utils';

describe('formatRating', () => {
  it('usa vírgula e uma casa decimal', () => {
    expect(formatRating(4.9)).toBe('4,9');
    expect(formatRating(5)).toBe('5,0');
    expect(formatRating(4.55)).toMatch(/^4,[56]$/);
  });
  it('devolve travessão sem valor', () => {
    expect(formatRating(null)).toBe('—');
    expect(formatRating(undefined)).toBe('—');
    expect(formatRating(Number.NaN)).toBe('—');
  });
});

describe('escala da nota (0 a 5)', () => {
  it('o filtro só oferece notas dentro da escala', () => {
    expect(RATING_MAX).toBe(5);
    for (const step of RATING_FILTER_STEPS) {
      expect(step).toBeGreaterThan(0);
      expect(step).toBeLessThanOrEqual(RATING_MAX);
    }
  });
});

describe('joinAddress', () => {
  it('não repete a cidade que já está na morada', () => {
    expect(joinAddress(['Av. Marginal, Vilankulo, Inhambane', 'Vilankulo'])).toBe('Av. Marginal, Vilankulo, Inhambane');
  });
  it('ignora maiúsculas e acentos', () => {
    expect(joinAddress(['Rua da Praia, Mocambique', 'MOÇAMBIQUE'])).toBe('Rua da Praia, Mocambique');
  });
  it('junta partes diferentes e ignora vazias', () => {
    expect(joinAddress(['Rua A', null, '  ', 'Maputo'])).toBe('Rua A, Maputo');
  });
  it('fica só com o texto mais completo quando um contém o outro', () => {
    expect(joinAddress(['Maputo', 'Maputo Cidade'])).toBe('Maputo Cidade');
  });
});

describe('optimizeImageUrl', () => {
  it('pede largura, formato automático e qualidade ao Unsplash', () => {
    const url = optimizeImageUrl('https://images.unsplash.com/photo-1?auto=format&fit=crop&w=1000&q=80', 400) ?? '';
    expect(url).toContain('w=400');
    expect(url).toContain('q=70');
    expect(url).toContain('auto=format');
  });
  it('não mexe em fotos de outros sítios', () => {
    const own = 'https://abc.supabase.co/storage/v1/object/public/hotel-images/a.jpg';
    expect(optimizeImageUrl(own, 400)).toBe(own);
  });
  it('devolve undefined sem URL', () => {
    expect(optimizeImageUrl(null)).toBeUndefined();
  });
});

describe('toHotelView: pagar no hotel', () => {
  const base: HotelListRow = {
    id: '1', name: 'Hotel', city: 'Maputo', province: null, address: null, description: null, image_url: null,
    latitude: null, longitude: null, rating: 4.5, status: 'active', approved: true, paused: false,
    owner_id: null, created_at: '2026-01-01', pay_at_hotel: true, hero_featured: false, hero_order: null, rooms: [],
  };
  it('lê o campo pay_at_hotel', () => {
    expect(toHotelView(base, null).payAtHotel).toBe(true);
    expect(toHotelView({ ...base, pay_at_hotel: false }, null).payAtHotel).toBe(false);
  });
});
