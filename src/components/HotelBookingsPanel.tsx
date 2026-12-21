import { useMemo, useState } from 'react';
import { Loader2, MessageCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import {
  BOOKING_STATUSES,
  STATUS_LABEL,
  friendlyBookingError,
  hotelActions,
  isBookingStatus,
  localToday,
  nightsBetween,
  type BookingStatus,
} from '@/lib/booking-status';
import { formatMZN } from '@/lib/format';
import { formatMzPhone, whatsappLink } from '@/lib/phone';

export type PanelBooking = {
  id: string;
  hotel_id?: string;
  special_requests?: string | null;
  guest_name: string;
  guest_email: string;
  guest_phone: string | null;
  guest_whatsapp?: string | null;
  booking_for_other?: boolean;
  guest_first_name?: string | null;
  guest_last_name?: string | null;
  check_in: string;
  check_out: string;
  guests: number;
  total_amount: number;
  status: string;
};

type Props = {
  bookings: PanelBooking[];
  onChanged: () => Promise<void> | void;
  /** Quando indicado (administração geral), cada reserva mostra o nome do hotel a que pertence. */
  hotelNames?: Record<string, string>;
  title?: string;
};

const BADGE: Record<BookingStatus, string> = {
  pending: 'bg-amber-100 text-amber-900',
  confirmed: 'bg-emerald-100 text-emerald-900',
  completed: 'bg-slate-200 text-slate-800',
  cancelled: 'bg-rose-100 text-rose-900',
  rejected: 'bg-rose-100 text-rose-900',
  unavailable: 'bg-orange-100 text-orange-900',
};

const ACTION_LABEL: Record<BookingStatus, string> = {
  pending: 'Reabrir',
  confirmed: 'Confirmar',
  completed: 'Concluir estadia',
  cancelled: 'Cancelar',
  rejected: 'Recusar pedido',
  unavailable: 'Sem disponibilidade',
};

/** Pergunta de confirmação antes de decisões que avisam o hóspede e não se desfazem. */
const CONFIRM_TEXT: Partial<Record<BookingStatus, string>> = {
  cancelled: 'Cancelar esta reserva? O quarto volta a ficar livre.',
  rejected: 'Recusar este pedido de reserva? O hóspede será avisado e o quarto fica livre.',
  unavailable: 'Marcar este pedido como sem disponibilidade? O hóspede será avisado e o quarto fica livre.',
};

/** Reservas recebidas pelo hotel: contacto do hóspede por WhatsApp e acções de estado. */
export function HotelBookingsPanel({ bookings, onChanged, hotelNames, title = 'Reservas recebidas' }: Props) {
  const [filter, setFilter] = useState<'all' | BookingStatus>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const today = localToday();

  const counts = useMemo(() => {
    const result: Record<string, number> = { all: bookings.length };
    for (const status of BOOKING_STATUSES) result[status] = bookings.filter((b) => b.status === status).length;
    return result;
  }, [bookings]);

  const visible = filter === 'all' ? bookings : bookings.filter((b) => b.status === filter);

  async function change(booking: PanelBooking, next: BookingStatus) {
    const question = CONFIRM_TEXT[next];
    if (question && !window.confirm(question)) return;
    setBusyId(booking.id);
    try {
      const { data, error } = await supabase.from('bookings').update({ status: next }).eq('id', booking.id).select('id');
      if (error) throw new Error(error.message);
      if (!data || data.length === 0) throw new Error('Não foi possível alterar esta reserva.');
      toast.success('Reserva ' + STATUS_LABEL[next].toLowerCase() + '.');
      await onChanged();
    } catch (e) {
      toast.error(friendlyBookingError(e instanceof Error ? e.message : 'Não foi possível alterar a reserva.'));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className='rounded-2xl border bg-card p-5 sm:p-7'>
      <div className='mb-4 flex flex-wrap items-center justify-between gap-3'>
        <h2 className='text-xl font-semibold'>{title}</h2>
        {counts['pending'] ? (
          <span className='rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900'>
            {counts['pending']} a aguardar a sua confirmação
          </span>
        ) : null}
      </div>

      <div className='mb-4 flex flex-wrap gap-2' role='tablist' aria-label='Filtrar reservas por estado'>
        {(['all', ...BOOKING_STATUSES] as const).map((key) => (
          <button
            key={key}
            type='button'
            role='tab'
            aria-selected={filter === key}
            onClick={() => setFilter(key)}
            className={
              'rounded-full border px-3 py-1.5 text-sm font-medium transition ' +
              (filter === key ? 'border-primary bg-primary text-primary-foreground' : 'bg-background hover:bg-muted')
            }
          >
            {key === 'all' ? 'Todas' : STATUS_LABEL[key]} ({counts[key] ?? 0})
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <p className='text-sm text-muted-foreground'>
          {bookings.length === 0
            ? hotelNames
              ? 'Ainda não existem reservas.'
              : 'Ainda não existem reservas para este hotel.'
            : 'Não há reservas neste estado.'}
        </p>
      ) : (
        <div className='space-y-3'>
          {visible.map((b) => {
            const status = isBookingStatus(b.status) ? b.status : null;
            const nights = nightsBetween(b.check_in, b.check_out);
            const actions = hotelActions(b.status, b.check_in, today);
            const busy = busyId === b.id;
            return (
              <article id={'booking-' + b.id} key={b.id} className='scroll-mt-24 rounded-xl border p-4 text-sm'>
                <div className='flex flex-wrap items-start justify-between gap-2'>
                  <div>
                    {hotelNames && b.hotel_id ? (
                      <p className='text-xs font-bold uppercase tracking-wide text-primary'>{hotelNames[b.hotel_id] ?? 'Hotel'}</p>
                    ) : null}
                    <p className='font-semibold'>{b.guest_name}</p>
                    {b.booking_for_other && <span className='mt-1 inline-flex rounded-full bg-sky-100 px-2.5 py-1 text-[11px] font-semibold text-sky-900'>Reserva para outra pessoa</span>}
                    <p className='text-xs text-muted-foreground'>Código {b.id.slice(0, 8).toUpperCase()}</p>
                  </div>
                  <span className={'rounded-full px-3 py-1 text-xs font-semibold ' + (status ? BADGE[status] : 'bg-muted')}>
                    {status ? STATUS_LABEL[status] : b.status}
                  </span>
                </div>

                <p className='mt-2 text-muted-foreground'>
                  {b.check_in} → {b.check_out} · {nights} noite(s) · {b.guests} hóspede(s) ·{' '}
                  <span className='font-semibold text-foreground'>{formatMZN(Number(b.total_amount))}</span>
                </p>

                <div className='mt-2 flex flex-wrap items-center gap-x-4 gap-y-1'>
                  <a href={'mailto:' + b.guest_email} className='text-primary underline'>{b.guest_email}</a>
                  {b.guest_phone && <a href={'tel:' + b.guest_phone} className='text-foreground underline'>Contacto {formatMzPhone(b.guest_phone)}</a>}
                  {(b.guest_whatsapp || b.guest_phone) ? (
                    <a
                      href={whatsappLink(b.guest_whatsapp || b.guest_phone || '')}
                      target='_blank'
                      rel='noopener noreferrer'
                      className='inline-flex items-center gap-1 font-medium text-emerald-700 underline'
                    >
                      <MessageCircle className='size-4' />WhatsApp {formatMzPhone(b.guest_whatsapp || b.guest_phone)}
                    </a>
                  ) : (
                    <span className='text-xs text-muted-foreground'>Sem WhatsApp registado</span>
                  )}
                </div>

                {b.special_requests ? (
                  <p className='mt-2 rounded-lg bg-muted/50 p-2 text-xs text-muted-foreground'>
                    <span className='font-semibold text-foreground'>Pedidos especiais: </span>
                    {b.special_requests}
                  </p>
                ) : null}

                {actions.length > 0 && (
                  <div className='mt-3 flex flex-wrap gap-2'>
                    {actions.map((next) => (
                      <Button
                        key={next}
                        size='sm'
                        variant={next === 'confirmed' || next === 'completed' ? 'default' : 'outline'}
                        disabled={busy}
                        onClick={() => void change(b, next)}
                      >
                        {busy ? <Loader2 className='animate-spin' /> : null}
                        {ACTION_LABEL[next]}
                      </Button>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
