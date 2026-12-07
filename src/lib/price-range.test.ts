import { describe, expect, it } from 'vitest';
import { matchesPriceRange } from '@/lib/hotel-utils';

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
