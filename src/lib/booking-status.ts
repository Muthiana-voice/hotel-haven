
// Estados das reservas e o que cada pessoa pode fazer. A regra final está na base de dados
// (gatilho protect_booking_update_fields); aqui só se escondem os botões que não fazem sentido.

export type BookingStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'rejected' | 'unavailable';

export const BOOKING_STATUSES: readonly BookingStatus[] = ['pending', 'confirmed', 'completed', 'cancelled', 'rejected', 'unavailable'];

export const STATUS_LABEL: Record<BookingStatus, string> = {
  pending: 'Pendente',
  confirmed: 'Confirmada',
  completed: 'Concluída',
  cancelled: 'Cancelada',
  rejected: 'Recusada',
  unavailable: 'Sem disponibilidade',
};

/** Explicação curta para o hóspede quando o hotel não aceita o pedido. */
export const STATUS_HINT: Partial<Record<BookingStatus, string>> = {
  rejected: 'O hotel recusou este pedido. Pode procurar outro quarto ou outro hotel.',
  unavailable: 'O hotel não tem disponibilidade nestas datas. Experimente outras datas ou outro quarto.',
};

export function isBookingStatus(value: string): value is BookingStatus {
  return (BOOKING_STATUSES as readonly string[]).includes(value);
}

/**
 * Acções que o hotel pode fazer. "Concluir" só depois de começar a estadia.
 * Um pedido novo é aceite, recusado ou marcado sem disponibilidade; "cancelada" fica para
 * o cancelamento pelo cliente e para reservas que o hotel já tinha confirmado.
 */
export function hotelActions(status: string, checkIn: string, today: string): BookingStatus[] {
  if (status === 'pending') return ['confirmed', 'rejected', 'unavailable'];
  if (status === 'confirmed') return today >= checkIn ? ['completed', 'cancelled'] : ['cancelled'];
  return [];
}

/** Acções que o hóspede pode fazer: só cancelar reservas ainda activas. */
export function guestCanCancel(status: string): boolean {
  return status === 'pending' || status === 'confirmed';
}

export function nightsBetween(checkIn: string, checkOut: string): number {
  const nights = Math.round((Date.parse(checkOut) - Date.parse(checkIn)) / 86400000);
  return Number.isFinite(nights) && nights > 0 ? nights : 0;
}

/** Data de hoje no fuso do navegador, no formato AAAA-MM-DD. */
export function localToday(): string {
  return new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

/** Traduz mensagens do servidor (gatilhos e políticas) para algo que o utilizador entende. */
export function friendlyBookingError(message: string): string {
  if (/transi[cç][aã]o de estado inv[aá]lida/i.test(message)) return 'Esta mudança de estado não é permitida para esta reserva.';
  if (/s[oó] pode alterar o estado/i.test(message)) return 'Só pode alterar o estado da reserva.';
  if (/j[aá] n[aã]o pode ser cancelada/i.test(message)) return 'Esta reserva já não pode ser cancelada.';
  if (/permiss[aã]o|row-level security|42501/i.test(message)) return 'Não tem permissão para alterar esta reserva.';
  if (/fetch failed|failed to fetch|network/i.test(message)) return 'Sem ligação ao servidor. Tente novamente dentro de instantes.';
  return message;
}
