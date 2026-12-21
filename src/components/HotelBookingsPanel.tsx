import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, CheckCircle2, Clock3, History, MessageCircle, Users, Wallet } from 'lucide-react';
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
  hotelNames?: Record<string, string>;
  title?: string;
  mode?: 'all' | 'active' | 'history';
};

const BADGE: Record<BookingStatus, string> = {
  pending: 'border-amber-200 bg-amber-50 text-amber-800',
  confirmed: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  completed: 'border-slate-200 bg-slate-100 text-slate-700',
  cancelled: 'border-rose-200 bg-rose-50 text-rose-800',
  rejected: 'border-rose-200 bg-rose-50 text-rose-800',
  unavailable: 'border-orange-200 bg-orange-50 text-orange-800',
};

const ACTION_LABEL: Record<BookingStatus, string> = {
  pending: 'Reabrir',
  confirmed: 'Confirmar',
  completed: 'Concluir estadia',
  cancelled: 'Cancelar',
  rejected: 'Recusar pedido',
  unavailable: 'Sem disponibilidade',
};

const CONFIRM_TEXT: Partial<Record<BookingStatus, string>> = {
  cancelled: 'Cancelar esta reserva? O quarto volta a ficar livre.',
  rejected: 'Recusar este pedido de reserva? O hóspede será avisado e o quarto fica livre.',
  unavailable: 'Marcar este pedido como sem disponibilidade? O hóspede será avisado e o quarto fica livre.',
};

type StayRecord = { booking_id: string; checked_in_at: string | null; checked_out_at: string | null };

const formatDateTime = (value: string | null) => value
  ? new Date(value).toLocaleString('pt-MZ', { dateStyle: 'medium', timeStyle: 'short' })
  : '—';

const formatDate = (value: string) => new Date(value + 'T00:00:00').toLocaleDateString('pt-MZ', {
  day: '2-digit', month: 'short', year: 'numeric',
});

const isHistoryStatus = (status: string) =>
  status === 'completed' || status === 'cancelled' || status === 'rejected' || status === 'unavailable';

/** Reservas actuais e histórico do hotel, com acções restritas aos pedidos ainda activos. */
export function HotelBookingsPanel({ bookings, onChanged, hotelNames, title, mode = 'all' }: Props) {
  const [filter, setFilter] = useState<'all' | BookingStatus>('all');
  const [busyId, setBusyId] = useState<string | null>(null);\n  const [stays, setStays] = useState<Record<string, StayRecord>>({});
  const today = localToday();\n\n  useEffect(() => {\n    let active = true;\n    const ids = bookings.map((booking) => booking.id);\n    if (!ids.length) { setStays({}); return; }\n    void supabase.from('booking_stays').select('booking_id,checked_in_at,checked_out_at').in('booking_id', ids)\n      .then(({ data, error }) => {\n        if (!active) return;\n        if (error) { toast.error('Não foi possível carregar os registos de estadia: ' + error.message); return; }\n        setStays(Object.fromEntries((data ?? []).map((stay) => [stay.booking_id, stay as StayRecord])));\n      });\n    return () => { active = false; };\n  }, [bookings]);

  const scopedBookings = useMemo(() => {
    if (mode === 'active') return bookings.filter((b) => b.status === 'pending' || b.status === 'confirmed');
    if (mode === 'history') return bookings.filter((b) => isHistoryStatus(b.status));
    return bookings;
  }, [bookings, mode]);

  const counts = useMemo(() => {
    const result: Record<string, number> = { all: scopedBookings.length };
    for (const status of BOOKING_STATUSES) result[status] = scopedBookings.filter((b) => b.status === status).length;
    return result;
  }, [scopedBookings]);

  const visible = filter === 'all' ? scopedBookings : scopedBookings.filter((b) => b.status === filter);
  const pendingCount = bookings.filter((b) => b.status === 'pending').length;
  const confirmedCount = bookings.filter((b) => b.status === 'confirmed').length;
  const historyCount = bookings.filter((b) => isHistoryStatus(b.status)).length;
  const revenue = bookings.filter((b) => b.status === 'confirmed' || b.status === 'completed')
    .reduce((sum, b) => sum + Number(b.total_amount || 0), 0);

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

  const defaultTitle = mode === 'active' ? 'Reservas actuais' : mode === 'history' ? 'Histórico de reservas' : 'Reservas recebidas';\n\n  async function registerStayAction(booking: PanelBooking, action: 'hotel_check_in' | 'hotel_check_out') {\n    setBusyId(booking.id);\n    try {\n      const { error } = await (supabase as any).rpc(action, { p_booking_id: booking.id });\n      if (error) throw error;\n      toast.success(action === 'hotel_check_in' ? 'Check-in registado.' : 'Check-out registado e estadia concluída.');\n      await onChanged();\n      const { data, error: stayError } = await supabase.from('booking_stays').select('booking_id,checked_in_at,checked_out_at').eq('booking_id', booking.id).maybeSingle();\n      if (stayError) throw stayError;\n      setStays((current) => ({ ...current, ...(data ? { [booking.id]: data as StayRecord } : {}) }));\n    } catch (e) {\n      toast.error(e instanceof Error ? e.message : 'Não foi possível registar a operação.');\n    } finally { setBusyId(null); }\n  }

  return (
    <section className='overflow-hidden rounded-[1.75rem] border bg-card shadow-soft'>
      <div className='relative isolate overflow-hidden border-b bg-gradient-to-br from-primary/[0.09] via-card to-card p-5 sm:p-7'>
        <div aria-hidden='true' className='pointer-events-none absolute -right-12 -top-16 size-52 rounded-full bg-primary/10 blur-3xl' />
        <div className='relative flex flex-wrap items-start justify-between gap-3'>
          <div>
            <p className='text-[10px] font-extrabold uppercase tracking-[0.18em] text-primary'>
              {mode === 'history' ? 'Arquivo de actividade' : 'Operação hoteleira'}
            </p>
            <h2 className='mt-1 font-display text-2xl font-extrabold tracking-tight sm:text-3xl'>{title ?? defaultTitle}</h2>
            <p className='mt-1 max-w-2xl text-sm text-muted-foreground'>
              {mode === 'history'
                ? 'Consulte estadias concluídas e pedidos encerrados. O histórico fica guardado para acompanhamento da actividade do hotel.'
                : mode === 'active'
                  ? 'Acompanhe os pedidos, confirme estadias e mantenha a disponibilidade dos quartos actualizada.'
                  : 'Acompanhe os pedidos recebidos e gira o estado de cada reserva.'}
            </p>
          </div>
          <span className='inline-flex items-center gap-2 rounded-full border bg-background/80 px-3 py-2 text-xs font-bold shadow-sm'>
            {mode === 'history' ? <History className='size-4 text-primary' /> : <CalendarDays className='size-4 text-primary' />}
            {scopedBookings.length} registo(s)
          </span>
        </div>

        {mode !== 'history' && (
          <div className='relative mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4'>
            <div className='rounded-2xl border bg-background/85 p-3'>
              <span className='flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground'><Clock3 className='size-3.5 text-amber-600' />Por confirmar</span>
              <p className='mt-1 text-2xl font-extrabold tabular-nums'>{pendingCount}</p>
            </div>
            <div className='rounded-2xl border bg-background/85 p-3'>
              <span className='flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground'><CheckCircle2 className='size-3.5 text-emerald-600' />Confirmadas</span>
              <p className='mt-1 text-2xl font-extrabold tabular-nums'>{confirmedCount}</p>
            </div>
            <div className='rounded-2xl border bg-background/85 p-3'>
              <span className='flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground'><History className='size-3.5 text-slate-500' />No histórico</span>
              <p className='mt-1 text-2xl font-extrabold tabular-nums'>{historyCount}</p>
            </div>
            <div className='rounded-2xl border bg-background/85 p-3'>
              <span className='flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground'><Wallet className='size-3.5 text-primary' />Valor confirmado</span>
              <p className='mt-1 truncate text-lg font-extrabold tabular-nums'>{formatMZN(revenue)}</p>
            </div>
          </div>
        )}
        {mode === 'active' && pendingCount > 0 && (
          <p className='relative mt-3 inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900'>
            <span className='size-2 animate-pulse rounded-full bg-amber-500' />
            {pendingCount} pedido(s) aguardam a sua confirmação
          </p>
        )}
      </div>

      <div className='p-4 sm:p-6'>
        <div className='mb-4 flex gap-2 overflow-x-auto pb-1' role='tablist' aria-label='Filtrar reservas por estado'>
          {(['all', ...BOOKING_STATUSES] as const).filter((key) =>
            mode === 'active' ? key === 'all' || key === 'pending' || key === 'confirmed'
              : mode === 'history' ? key === 'all' || isHistoryStatus(key)
                : true
          ).map((key) => (
            <button
              key={key}
              type='button'
              role='tab'
              aria-selected={filter === key}
              onClick={() => setFilter(key)}
              className={'shrink-0 rounded-full border px-3.5 py-2 text-xs font-bold transition ' +
                (filter === key ? 'border-primary bg-primary text-primary-foreground shadow-sm' : 'bg-background text-muted-foreground hover:border-primary/30 hover:bg-primary/5 hover:text-primary')}
            >
              {key === 'all' ? 'Todas' : STATUS_LABEL[key]} <span className='ml-1 opacity-75'>{counts[key] ?? 0}</span>
            </button>
          ))}
        </div>

        {visible.length === 0 ? (
          <div className='grid place-items-center rounded-2xl border border-dashed bg-muted/20 px-5 py-12 text-center'>
            <span className='grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary'>
              {mode === 'history' ? <History className='size-6' /> : <CalendarDays className='size-6' />}
            </span>
            <p className='mt-3 font-bold'>{mode === 'history' ? 'Ainda não há histórico' : mode === 'active' ? 'Sem reservas por tratar' : 'Ainda não existem reservas'}</p>
            <p className='mt-1 max-w-md text-sm text-muted-foreground'>
              {mode === 'history'
                ? 'As reservas concluídas, canceladas ou recusadas aparecerão aqui.'
                : mode === 'active'
                  ? 'Quando um hóspede fizer um pedido, poderá geri-lo nesta área.'
                  : 'As novas reservas deste hotel serão apresentadas nesta área.'}
            </p>
          </div>
        ) : (
          <div className='grid gap-3 xl:grid-cols-2'>
            {visible.map((b) => {
              const status = isBookingStatus(b.status) ? b.status : null;
              const nights = nightsBetween(b.check_in, b.check_out);
              const actions = mode === 'history' ? [] : hotelActions(b.status, b.check_in, today);
              const busy = busyId === b.id;
              return (
                <article id={'booking-' + b.id} key={b.id} className='group rounded-2xl border bg-background p-4 transition hover:border-primary/30 hover:shadow-soft sm:p-5'>
                  <div className='flex items-start justify-between gap-3'>
                    <div className='min-w-0'>
                      {hotelNames && b.hotel_id && <p className='mb-1 text-[10px] font-extrabold uppercase tracking-wider text-primary'>{hotelNames[b.hotel_id] ?? 'Hotel'}</p>}
                      <p className='truncate text-base font-extrabold'>{b.guest_name}</p>
                      {b.booking_for_other && <span className='mt-1 inline-flex rounded-full bg-sky-50 px-2.5 py-1 text-[10px] font-bold text-sky-800'>Reserva para outra pessoa</span>}
                      <p className='mt-1 text-[10px] font-semibold tracking-wide text-muted-foreground'>REF. {b.id.slice(0, 8).toUpperCase()}</p>
                    </div>
                    <span className={'shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-extrabold ' + (status ? BADGE[status] : 'bg-muted')}>
                      {status ? STATUS_LABEL[status] : b.status}
                    </span>
                  </div>

                  <div className='mt-4 grid grid-cols-2 gap-2 rounded-xl bg-muted/35 p-3 sm:grid-cols-4'>
                    <div><p className='text-[10px] font-semibold uppercase tracking-wide text-muted-foreground'>Entrada</p><p className='mt-1 text-xs font-bold'>{formatDate(b.check_in)}</p></div>
                    <div><p className='text-[10px] font-semibold uppercase tracking-wide text-muted-foreground'>Saída</p><p className='mt-1 text-xs font-bold'>{formatDate(b.check_out)}</p></div>
                    <div><p className='text-[10px] font-semibold uppercase tracking-wide text-muted-foreground'>Duração</p><p className='mt-1 text-xs font-bold'>{nights} noite(s)</p></div>
                    <div><p className='text-[10px] font-semibold uppercase tracking-wide text-muted-foreground'>Hóspedes</p><p className='mt-1 inline-flex items-center gap-1 text-xs font-bold'><Users className='size-3.5 text-muted-foreground' />{b.guests}</p></div>
                  </div>

                  <div className='mt-3 flex flex-wrap items-center justify-between gap-2'>
                    <div>
                      <p className='text-[10px] font-semibold uppercase tracking-wide text-muted-foreground'>Valor da reserva</p>
                      <p className='text-lg font-extrabold text-foreground'>{formatMZN(Number(b.total_amount))}</p>
                    </div>
                    <div className='flex flex-wrap gap-2'>
                      {(b.guest_whatsapp || b.guest_phone) && (
                        <a href={whatsappLink(b.guest_whatsapp || b.guest_phone || '')} target='_blank' rel='noopener noreferrer'
                          className='inline-flex h-9 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100'>
                          <MessageCircle className='size-4' />WhatsApp
                        </a>
                      )}
                      <a href={'mailto:' + b.guest_email} className='inline-flex h-9 items-center rounded-full border px-3 text-xs font-bold text-muted-foreground transition hover:bg-muted'>E-mail</a>
                    </div>
                  </div>

                  <div className='mt-3 border-t pt-3'>
                    <p className='text-xs font-bold'>{b.guest_email}</p>
                    {b.guest_phone && <p className='mt-0.5 text-xs text-muted-foreground'>Contacto: {formatMzPhone(b.guest_phone)}</p>}
                    {b.guest_whatsapp && <p className='mt-0.5 text-xs text-muted-foreground'>WhatsApp: {formatMzPhone(b.guest_whatsapp)}</p>}
                    {b.special_requests && <p className='mt-2 rounded-xl border border-dashed bg-muted/30 p-2.5 text-xs text-muted-foreground'><strong className='text-foreground'>Pedido especial: </strong>{b.special_requests}</p>}
                  </div>

                  {mode !== 'history' && (b.status === 'confirmed' || b.status === 'completed') && (
                    <div className='mt-4 rounded-xl border bg-muted/20 p-3'>
                      <p className='text-[10px] font-extrabold uppercase tracking-wider text-muted-foreground'>Operação de recepção</p>
                      <div className='mt-2 grid gap-1 text-xs text-muted-foreground sm:grid-cols-2'>
                        <p>Check-in: <strong className='text-foreground'>{formatDateTime(stays[b.id]?.checked_in_at ?? null)}</strong></p>
                        <p>Check-out: <strong className='text-foreground'>{formatDateTime(stays[b.id]?.checked_out_at ?? null)}</strong></p>
                      </div>
                      {b.status === 'confirmed' && (
                        <div className='mt-3 flex flex-wrap gap-2'>
                          {!stays[b.id]?.checked_in_at && b.check_in <= today && (
                            <Button size='sm' className='rounded-full' disabled={busy} onClick={() => void registerStayAction(b, 'hotel_check_in')}>Registar check-in</Button>
                          )}
                          {!!stays[b.id]?.checked_in_at && !stays[b.id]?.checked_out_at && (
                            <Button size='sm' variant='outline' className='rounded-full' disabled={busy} onClick={() => {
                              if (window.confirm('Registar o check-out e concluir esta estadia?')) void registerStayAction(b, 'hotel_check_out');
                            }}>Registar check-out</Button>
                          )}
                        </div>
                      )}
                      {b.status === 'confirmed' && !stays[b.id]?.checked_in_at && b.check_in > today && (
                        <p className='mt-2 text-[11px] text-muted-foreground'>O check-in ficará disponível na data de entrada da reserva.</p>
                      )}
                    </div>
                  )}

                  {actions.length > 0 && (
                    <div className='mt-4 flex flex-wrap gap-2'>
                      {actions.map((next) => (
                        <Button key={next} size='sm' variant={next === 'confirmed' || next === 'completed' ? 'default' : 'outline'}
                          className='rounded-full' disabled={busy} onClick={() => void change(b, next)}>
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
      </div>
    </section>
  );
}
