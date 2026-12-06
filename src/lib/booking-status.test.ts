import { describe, expect, it } from 'vitest';
import { friendlyBookingError, guestCanCancel, hotelActions, isBookingStatus, nightsBetween } from './booking-status';

describe('hotelActions', () => {
  it('pendente: confirmar ou cancelar', () => {
    expect(hotelActions('pending', '2026-12-20', '2026-12-10')).toEqual(['confirmed', 'cancelled']);
  });
  it('confirmada: só concluir depois do início da estadia', () => {
    expect(hotelActions('confirmed', '2026-12-20', '2026-12-10')).toEqual(['cancelled']);
    expect(hotelActions('confirmed', '2026-12-20', '2026-12-20')).toEqual(['completed', 'cancelled']);
  });
  it('concluída e cancelada: sem acções', () => {
    expect(hotelActions('completed', '2026-12-20', '2026-12-25')).toEqual([]);
    expect(hotelActions('cancelled', '2026-12-20', '2026-12-25')).toEqual([]);
  });
});

describe('guestCanCancel / isBookingStatus / nightsBetween', () => {
  it('o hóspede só cancela reservas activas', () => {
    expect(guestCanCancel('pending')).toBe(true);
    expect(guestCanCancel('confirmed')).toBe(true);
    expect(guestCanCancel('completed')).toBe(false);
    expect(guestCanCancel('cancelled')).toBe(false);
  });
  it('reconhece estados válidos', () => {
    expect(isBookingStatus('pending')).toBe(true);
    expect(isBookingStatus('xpto')).toBe(false);
  });
  it('conta noites', () => {
    expect(nightsBetween('2026-12-20', '2026-12-23')).toBe(3);
    expect(nightsBetween('2026-12-20', '2026-12-20')).toBe(0);
    expect(nightsBetween('', '')).toBe(0);
  });
});

describe('friendlyBookingError', () => {
  it('traduz erros dos gatilhos', () => {
    expect(friendlyBookingError('Transição de estado inválida: pending para completed')).toMatch(/não é permitida/);
    expect(friendlyBookingError('Esta reserva já não pode ser cancelada')).toMatch(/já não pode/);
    expect(friendlyBookingError('outra coisa')).toBe('outra coisa');
  });
});
