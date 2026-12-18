import { describe, expect, it } from 'vitest';
import { BOOKING_STATUSES, STATUS_HINT, STATUS_LABEL, friendlyBookingError, guestCanCancel, hotelActions, isBookingStatus, nightsBetween } from './booking-status';

describe('hotelActions', () => {
  it('pendente: confirmar, recusar ou marcar sem disponibilidade', () => {
    expect(hotelActions('pending', '2026-12-20', '2026-12-10')).toEqual(['confirmed', 'rejected', 'unavailable']);
  });
  it('confirmada: só concluir depois do início da estadia', () => {
    expect(hotelActions('confirmed', '2026-12-20', '2026-12-10')).toEqual(['cancelled']);
    expect(hotelActions('confirmed', '2026-12-20', '2026-12-20')).toEqual(['completed', 'cancelled']);
  });
  it('concluída, cancelada, recusada e sem disponibilidade: sem acções', () => {
    expect(hotelActions('completed', '2026-12-20', '2026-12-25')).toEqual([]);
    expect(hotelActions('cancelled', '2026-12-20', '2026-12-25')).toEqual([]);
    expect(hotelActions('rejected', '2026-12-20', '2026-12-10')).toEqual([]);
    expect(hotelActions('unavailable', '2026-12-20', '2026-12-10')).toEqual([]);
  });
});

describe('guestCanCancel / isBookingStatus / nightsBetween', () => {
  it('o hóspede só cancela reservas activas', () => {
    expect(guestCanCancel('pending')).toBe(true);
    expect(guestCanCancel('confirmed')).toBe(true);
    expect(guestCanCancel('completed')).toBe(false);
    expect(guestCanCancel('cancelled')).toBe(false);
    expect(guestCanCancel('rejected')).toBe(false);
    expect(guestCanCancel('unavailable')).toBe(false);
  });
  it('reconhece estados válidos', () => {
    expect(isBookingStatus('pending')).toBe(true);
    expect(isBookingStatus('rejected')).toBe(true);
    expect(isBookingStatus('unavailable')).toBe(true);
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

describe('estados novos', () => {
  it('cada estado tem um nome em português', () => {
    for (const status of BOOKING_STATUSES) expect(STATUS_LABEL[status]).toBeTruthy();
    expect(STATUS_LABEL.rejected).toBe('Recusada');
    expect(STATUS_LABEL.unavailable).toBe('Sem disponibilidade');
  });
  it('o hóspede recebe uma explicação quando o hotel não aceita o pedido', () => {
    expect(STATUS_HINT.rejected).toMatch(/recusou/);
    expect(STATUS_HINT.unavailable).toMatch(/disponibilidade/);
  });
});
