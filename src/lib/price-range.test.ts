import { describe, expect, it } from 'vitest';
import { getAvailableRoomPrices, matchesPriceRange } from '@/lib/hotel-utils';

describe('matchesPriceRange', () => {
  const prices = [2500, 5000, 8500, 12000];

  it('aceita qualquer preço quando não há limites', () => {
    expect(matchesPriceRange(prices, 0, 0)).toBe(true);
  });

  it('aplica apenas o limite mínimo', () => {
    expect(matchesPriceRange(prices, 8000, 0)).toBe(true);
    expect(matchesPriceRange(prices, 13000, 0)).toBe(false);
  });

  it('aplica apenas o limite máximo', () => {
    expect(matchesPriceRange(prices, 0, 2500)).toBe(true);
    expect(matchesPriceRange(prices, 0, 2000)).toBe(false);
  });

  it('inclui os extremos da faixa', () => {
    expect(matchesPriceRange(prices, 5000, 8500)).toBe(true);
  });

  it('devolve false quando nenhum quarto está dentro da faixa', () => {
    expect(matchesPriceRange(prices, 6000, 8000)).toBe(false);
  });

  it('devolve false para uma lista vazia quando há limites', () => {
    expect(matchesPriceRange([], 1000, 5000)).toBe(false);
  });
});

describe('getAvailableRoomPrices', () => {
  const rooms = [
    { id: 'r1', price: 2500 },
    { id: 'r2', price: 5000 },
    { id: 'r3', price: 8500 },
    { id: 'r4', price: null },
  ];

  it('usa apenas os preços dos quartos livres nas datas', () => {
    expect(getAvailableRoomPrices(rooms, ['r2', 'r3', 'r4'])).toEqual([5000, 8500]);
  });

  it('devolve uma lista vazia quando não há quartos livres', () => {
    expect(getAvailableRoomPrices(rooms, [])).toEqual([]);
  });

  it('ignora identificadores que não pertencem ao hotel', () => {
    expect(getAvailableRoomPrices(rooms, ['unknown'])).toEqual([]);
  });
});
