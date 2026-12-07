import { describe, expect, it } from 'vitest';
import { firstConflict, formatDatePt, rangesOverlap, validStay } from './availability';

describe('rangesOverlap', () => {
  it('detecta sobreposição', () => {
    expect(rangesOverlap('2026-12-20', '2026-12-23', '2026-12-22', '2026-12-25')).toBe(true);
    expect(rangesOverlap('2026-12-20', '2026-12-30', '2026-12-22', '2026-12-25')).toBe(true);
  });
  it('a saída de uma estadia pode ser a entrada de outra', () => {
    expect(rangesOverlap('2026-12-20', '2026-12-22', '2026-12-22', '2026-12-25')).toBe(false);
    expect(rangesOverlap('2026-12-25', '2026-12-27', '2026-12-22', '2026-12-25')).toBe(false);
  });
});

describe('firstConflict', () => {
  const busy = [{ check_in: '2026-12-22', check_out: '2026-12-25' }];
  it('encontra o conflito', () => {
    expect(firstConflict(busy, '2026-12-23', '2026-12-24')).toEqual(busy[0]);
  });
  it('sem conflito ou datas inválidas devolve null', () => {
    expect(firstConflict(busy, '2026-12-25', '2026-12-27')).toBeNull();
    expect(firstConflict(busy, '', '')).toBeNull();
    expect(firstConflict(busy, '2026-12-24', '2026-12-23')).toBeNull();
    expect(firstConflict(busy, '2026-02-30', '2026-03-02')).toBeNull();
  });
});

describe('validStay / formatDatePt', () => {
  it('rejeita datas incompletas, invertidas ou passadas', () => {
    expect(validStay(undefined, '2099-01-02')).toBeNull();
    expect(validStay('2099-01-05', '2099-01-02')).toBeNull();
    expect(validStay('2000-01-01', '2000-01-03')).toBeNull();
    expect(validStay('abc', 'def')).toBeNull();
    expect(validStay('2026-02-30', '2026-03-02')).toBeNull();
    expect(validStay('2026-12-10', '2026-13-01')).toBeNull();
  });
  it('aceita datas futuras válidas', () => {
    expect(validStay('2099-01-01', '2099-01-03')).toEqual({ checkIn: '2099-01-01', checkOut: '2099-01-03' });
  });
  it('formata em português', () => {
    expect(formatDatePt('2026-12-20')).toBe('20/12/2026');
  });
});
