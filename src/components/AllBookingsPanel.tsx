import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, LayoutDashboard } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { HotelBookingsPanel, type PanelBooking } from '@/components/HotelBookingsPanel';
import { supabase } from '@/integrations/supabase/client';

type HotelRef = { id: string; name: string; city: string };

type Props = {
  hotels: HotelRef[];
  /** Chamado depois de uma reserva mudar de estado, para a administração actualizar os totais. */
  onChanged?: () => Promise<void> | void;
};

/** Máximo de reservas carregadas de uma vez (as mais recentes primeiro). */
const BOOKINGS_LIMIT = 500;

/**
 * Reservas de todos os hotéis para o administrador geral. A segurança continua na base de dados:
 * só o super_admin lê e altera reservas de qualquer hotel (políticas RLS e gatilho de estados).
 */
export function AllBookingsPanel({ hotels, onChanged }: Props) {
  const [bookings, setBookings] = useState<PanelBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [hotelFilter, setHotelFilter] = useState('all');

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('bookings')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(BOOKINGS_LIMIT);
    if (error) {
      toast.error('Não foi possível carregar as reservas: ' + error.message);
      return;
    }
    setBookings(data ?? []);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      await load();
      if (active) setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [load]);

  const hotelNames = useMemo(() => Object.fromEntries(hotels.map((h) => [h.id, h.name])), [hotels]);

  // Só entram na lista os hotéis que já têm reservas; os que têm pedidos pendentes aparecem primeiro.
  const hotelOptions = useMemo(() => {
    const totals = new Map<string, { total: number; pending: number }>();
    for (const b of bookings) {
      if (!b.hotel_id) continue;
      const entry = totals.get(b.hotel_id) ?? { total: 0, pending: 0 };
      entry.total += 1;
      if (b.status === 'pending') entry.pending += 1;
      totals.set(b.hotel_id, entry);
    }
    return Array.from(totals.entries())
      .map(([id, count]) => ({ id, name: hotelNames[id] ?? 'Hotel', ...count }))
      .sort((a, b) => b.pending - a.pending || a.name.localeCompare(b.name, 'pt'));
  }, [bookings, hotelNames]);

  const visible = hotelFilter === 'all' ? bookings : bookings.filter((b) => b.hotel_id === hotelFilter);

  async function afterChange() {
    await load();
    await onChanged?.();
  }

  if (loading) {
    return (
      <div className='grid min-h-[30vh] place-items-center'>
        <Loader2 className='animate-spin' />
      </div>
    );
  }

  return (
    <div className='space-y-4'>
      <div className='flex flex-wrap items-end gap-3 rounded-3xl border bg-card p-4 shadow-soft sm:p-5'>
        <label className='block min-w-0 max-w-xl flex-1 text-sm font-medium'>
          Hotel
          <select
            value={hotelFilter}
            onChange={(e) => setHotelFilter(e.target.value)}
            className='mt-1 h-11 w-full rounded-2xl border bg-background px-3'
          >
            <option value='all'>Todos os hotéis ({bookings.length})</option>
            {hotelOptions.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name} · {h.pending > 0 ? h.pending + ' pendente(s) · ' : ''}
                {h.total} reserva(s)
              </option>
            ))}
          </select>
        </label>
        {hotelFilter !== 'all' ? (
          <Button asChild variant='outline' className='rounded-full'>
            <a href={'/admin/hotel?hotel=' + encodeURIComponent(hotelFilter)}>
              <LayoutDashboard className='mr-2 size-4' />
              Abrir painel do hotel
            </a>
          </Button>
        ) : null}
      </div>
      {bookings.length >= BOOKINGS_LIMIT ? (
        <p className='text-xs text-muted-foreground'>
          A mostrar as {BOOKINGS_LIMIT} reservas mais recentes. Para ver as anteriores, abra o painel de cada hotel.
        </p>
      ) : null}
      <HotelBookingsPanel
        bookings={visible}
        hotelNames={hotelNames}
        title={hotelFilter === 'all' ? 'Reservas de todos os hotéis' : 'Reservas do hotel'}
        onChanged={afterChange}
      />
    </div>
  );
}
