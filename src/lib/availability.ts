import { queryOptions } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { localToday } from '@/lib/booking-status';

export type DateRange = { check_in: string; check_out: string };

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function isValidDate(value: string): boolean {
  if (!DATE.test(value)) return false;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

/** Estadias [entrada, saída): a saída de uma pode ser a entrada de outra. */
export function rangesOverlap(aIn: string, aOut: string, bIn: string, bOut: string): boolean {
  return aIn < bOut && aOut > bIn;
}

/** Primeira estadia ocupada que choca com as datas pedidas (ou null). */
export function firstConflict(ranges: readonly DateRange[], checkIn: string, checkOut: string): DateRange | null {
  if (!isValidDate(checkIn) || !isValidDate(checkOut) || checkOut <= checkIn) return null;
  return ranges.find((r) => rangesOverlap(checkIn, checkOut, r.check_in, r.check_out)) ?? null;
}

/** Datas válidas para pesquisar disponibilidade (entrada hoje ou depois, saída depois da entrada). */
export function validStay(checkIn?: string, checkOut?: string): { checkIn: string; checkOut: string } | null {
  if (!checkIn || !checkOut || !isValidDate(checkIn) || !isValidDate(checkOut)) return null;
  if (checkOut <= checkIn || checkIn < localToday()) return null;
  return { checkIn, checkOut };
}

/** "2026-12-20" -> "20/12/2026" */
export function formatDatePt(date: string): string {
  const [y, m, d] = date.split('-');
  return d && m && y ? d + '/' + m + '/' + y : date;
}

/** Datas ocupadas de um quarto (só datas, nunca dados de hóspedes). */
export const unavailableRangesQuery = (roomId: string) =>
  queryOptions({
    queryKey: ['unavailable-ranges', roomId],
    staleTime: 15_000,
    queryFn: async (): Promise<DateRange[]> => {
      const { data, error } = await supabase.rpc('get_room_unavailable_ranges', { p_room_id: roomId });
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });

/** Quartos (e hotéis) com vaga nas datas pedidas, para o número de hóspedes indicado. */
export const availableRoomsQuery = (checkIn: string, checkOut: string, guests: number) =>
  queryOptions({
    queryKey: ['available-rooms', checkIn, checkOut, guests],
    staleTime: 15_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_available_room_ids', {
        p_check_in: checkIn,
        p_check_out: checkOut,
        p_guests: guests,
      });
      if (error) throw new Error(error.message);
      const rows = data ?? [];
      return {
        roomIds: rows.map((r) => r.available_room_id),
        hotelIds: Array.from(new Set(rows.map((r) => r.available_hotel_id))),
      };
    },
  });
