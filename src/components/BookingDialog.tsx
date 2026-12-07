import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, Loader2 } from 'lucide-react';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { useAccount } from '@/lib/use-account';
import { formatMzPhone } from '@/lib/phone';
import { formatMZN } from '@/lib/format';
import { firstConflict, formatDatePt, rangesOverlap, unavailableRangesQuery } from '@/lib/availability';

export type BookingRoom = { id: string; name: string; capacity: number; price_per_night: number | string };

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hotelName: string;
  room: BookingRoom | null;
  defaults: { checkin?: string | undefined; checkout?: string | undefined; guests?: number | undefined };
};

const input = 'mt-1.5 h-11 w-full rounded-xl border bg-muted/60 px-3 text-[15px] outline-none transition focus:border-primary focus:bg-card focus:ring-2 focus:ring-ring/30';

function localToday(): string {
  return new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function parseLocalDate(value: string): Date | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return undefined;
  return date;
}

function toISODate(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return year + '-' + month + '-' + day;
}

function displayDate(value: string): string {
  const date = parseLocalDate(value);
  return date ? date.toLocaleDateString('pt-MZ', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Escolher data';
}

function nightsBetween(checkin: string, checkout: string): number {
  const start = parseLocalDate(checkin);
  const end = parseLocalDate(checkout);
  if (!start || !end) return 0;
  const startUtc = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const endUtc = Date.UTC(end.getFullYear(), end.getMonth(), end.getDate());
  return Math.round((endUtc - startUtc) / 86400000);
}

// Traduz mensagens técnicas do servidor para algo que o hóspede entende.
function friendly(message: string): string {
  if (/overlap|sobrepos|ocupad|indispon|already|unavailable/i.test(message)) return 'Este quarto já está reservado para essas datas. Escolha outras datas.';
  if (/capacity|capacidade/i.test(message)) return 'O número de hóspedes é superior à capacidade do quarto.';
  if (/fetch failed|failed to fetch|network/i.test(message)) return 'Sem ligação ao servidor. Tente novamente dentro de instantes.';
  if (/not authenticated|jwt|login|auth/i.test(message)) return 'Entre na sua conta para reservar.';
  return message;
}

export function BookingDialog({ open, onOpenChange, hotelName, room, defaults }: Props) {
  const { loading, account } = useAccount();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [checkin, setCheckin] = useState('');
  const [checkout, setCheckout] = useState('');
  const [guests, setGuests] = useState(1);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [checkinCalendarOpen, setCheckinCalendarOpen] = useState(false);
  const [checkoutCalendarOpen, setCheckoutCalendarOpen] = useState(false);

  // Cada vez que o diálogo abre, recomeça com as datas da pesquisa e os dados da conta.
  useEffect(() => {
    if (!open) return;
    setCheckin(defaults.checkin ?? '');
    setCheckout(defaults.checkout ?? '');
    setGuests(Math.max(1, Math.min(defaults.guests ?? 1, room?.capacity ?? 1)));
    setName(account?.name ?? '');
    setEmail(account?.email ?? '');
    setCheckinCalendarOpen(false);
    setCheckoutCalendarOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, room?.id, account?.id]);

  // Datas já ocupadas deste quarto (só datas): avisa antes de enviar e evita um erro do servidor.
  const busyQuery = useQuery({
    ...unavailableRangesQuery(room?.id ?? ''),
    enabled: open && !!room && !!account && !account.needsProfile,
    staleTime: 0,
    refetchOnMount: 'always',
  });
  const today = localToday();
  // Não mostramos ocupações antigas; a data de saída é exclusiva no cálculo das noites.
  const busyRanges = (busyQuery.data ?? []).filter((range) => range.check_out > today);
  const conflict = firstConflict(busyRanges, checkin, checkout);

  const todayDate = parseLocalDate(localToday()) ?? new Date();
  const checkinDate = parseLocalDate(checkin);
  const checkoutMin = checkinDate
    ? new Date(checkinDate.getFullYear(), checkinDate.getMonth(), checkinDate.getDate() + 1)
    : todayDate;
  const nights = nightsBetween(checkin, checkout);
  const total = room && nights > 0 ? nights * Number(room.price_per_night) : 0;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!room) return;
    if (!parseLocalDate(checkin) || !parseLocalDate(checkout)) { toast.error('Seleccione datas válidas para a entrada e a saída.'); return; }
    if (checkin < localToday()) { toast.error('A data de entrada não pode ser no passado.'); return; }
    if (nights < 1) { toast.error('A saída tem de ser pelo menos um dia depois da entrada.'); return; }
    if (busyQuery.isFetching) { toast.error('Aguarde pela actualização da disponibilidade.'); return; }
    if (conflict) { toast.error('Este quarto já está reservado entre ' + formatDatePt(conflict.check_in) + ' e ' + formatDatePt(conflict.check_out) + '.'); return; }
    if (guests < 1 || guests > room.capacity) { toast.error('Este quarto aceita até ' + room.capacity + ' hóspedes.'); return; }
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc('create_booking', {
        p_room_id: room.id,
        p_check_in: checkin,
        p_check_out: checkout,
        p_guests: guests,
        p_guest_name: name.trim(),
        p_guest_email: email.trim(),
      });
      if (error) throw new Error(error.message);
      const code = data?.id ? data.id.slice(0, 8).toUpperCase() : '';
      toast.success(code ? 'Reserva criada. Código: ' + code : 'Reserva criada.');
      void queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
      void queryClient.invalidateQueries({ queryKey: ['available-rooms'] });
      void queryClient.invalidateQueries({ queryKey: ['unavailable-ranges', room.id] });
      onOpenChange(false);
      void navigate({ to: '/reservas' });
    } catch (e) {
      toast.error(friendly(e instanceof Error ? e.message : 'Não foi possível criar a reserva.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='max-h-[92vh] max-w-md overflow-y-auto p-5 sm:p-6'>
        <DialogHeader>
          <DialogTitle className='font-display text-2xl font-extrabold'>Reservar quarto</DialogTitle>
        </DialogHeader>
        {room && (
          <p className='text-sm text-muted-foreground'>{room.name} · {hotelName}</p>
        )}

        {loading ? (
          <p className='py-6 text-center text-muted-foreground'>A carregar…</p>
        ) : !account ? (
          <div className='grid gap-3 py-4 text-center'>
            <p className='font-semibold'>Entre para reservar</p>
            <p className='text-sm text-muted-foreground'>Com a conta guarda o código da reserva e acompanha o estado em "Minhas reservas".</p>
            <Button asChild className='rounded-full'><Link to='/auth'>Entrar ou criar conta</Link></Button>
          </div>
        ) : account.needsProfile ? (
          <div className='grid gap-3 py-4 text-center'>
            <p className='font-semibold'>Complete o seu perfil para reservar</p>
            <p className='text-sm text-muted-foreground'>Precisamos do seu nome, apelido e WhatsApp para que o hotel possa confirmar a reserva.</p>
            <Button asChild className='rounded-full'>
              <Link to='/completar-perfil' search={{ next: typeof window === 'undefined' ? undefined : window.location.pathname + window.location.search }}>Completar perfil</Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} className='space-y-4'>
            <div className='grid grid-cols-2 gap-3'>
              <div className='space-y-1.5'>
                <span className='block text-sm font-medium'>Entrada</span>
                <Popover open={checkinCalendarOpen} onOpenChange={setCheckinCalendarOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      type='button'
                      variant='outline'
                      aria-label={'Data de entrada: ' + displayDate(checkin)}
                      className='h-11 w-full justify-start rounded-xl border bg-muted/60 px-3 text-left font-normal hover:bg-muted'
                    >
                      <CalendarDays className='mr-2 size-4 text-muted-foreground' />
                      <span className={checkin ? 'text-foreground' : 'text-muted-foreground'}>{displayDate(checkin)}</span>
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align='start' className='w-auto p-2'>
                    <Calendar
                      mode='single'
                      selected={checkinDate}
                      onSelect={(date) => {
                        if (!date) return;
                        const next = toISODate(date);
                        setCheckin(next);
                        if (checkout && checkout <= next) setCheckout('');
                        setCheckinCalendarOpen(false);
                      }}
                      disabled={(date) => {
                        const day = toISODate(date);
                        return day < today || busyRanges.some((range) => day >= range.check_in && day < range.check_out);
                      }}
                      captionLayout='dropdown'
                      startMonth={todayDate}
                      endMonth={new Date(todayDate.getFullYear() + 5, 11, 1)}
                    />
                  </PopoverContent>
                </Popover>
              </div>
              <div className='space-y-1.5'>
                <span className='block text-sm font-medium'>Saída</span>
                <Popover open={checkoutCalendarOpen} onOpenChange={setCheckoutCalendarOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      type='button'
                      variant='outline'
                      aria-label={'Data de saída: ' + displayDate(checkout)}
                      className='h-11 w-full justify-start rounded-xl border bg-muted/60 px-3 text-left font-normal hover:bg-muted'
                    >
                      <CalendarDays className='mr-2 size-4 text-muted-foreground' />
                      <span className={checkout ? 'text-foreground' : 'text-muted-foreground'}>{displayDate(checkout)}</span>
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align='start' className='w-auto p-2'>
                    <Calendar
                      mode='single'
                      selected={parseLocalDate(checkout)}
                      onSelect={(date) => {
                        if (!date) return;
                        setCheckout(toISODate(date));
                        setCheckoutCalendarOpen(false);
                      }}
                      disabled={(date) => {
                        const day = toISODate(date);
                        if (day < toISODate(checkoutMin)) return true;
                        return !!checkin && busyRanges.some((range) => rangesOverlap(checkin, day, range.check_in, range.check_out));
                      }}
                      captionLayout='dropdown'
                      startMonth={checkinDate ?? todayDate}
                      endMonth={new Date(Math.max(todayDate.getFullYear(), checkinDate?.getFullYear() ?? todayDate.getFullYear()) + 5, 11, 1)}
                    />
                  </PopoverContent>
                </Popover>
              </div>
            </div>
            {busyQuery.isFetching && (
              <p role='status' className='rounded-xl bg-muted/70 px-3 py-2 text-xs text-muted-foreground'>
                A actualizar a disponibilidade deste quarto…
              </p>
            )}
            {busyQuery.isError && (
              <p role='alert' className='rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950'>
                Não foi possível actualizar o calendário de ocupação. A disponibilidade será novamente confirmada pelo servidor.
                <button type='button' onClick={() => void busyQuery.refetch()} className='ml-1 font-bold underline underline-offset-2'>Tentar novamente</button>
              </p>
            )}
            {conflict && (
              <p role='alert' className='rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive'>
                Este quarto já está reservado entre {formatDatePt(conflict.check_in)} e {formatDatePt(conflict.check_out)}. Escolha outras datas.
              </p>
            )}
            {busyRanges.length > 0 && (
              <p className='text-xs text-muted-foreground'>
                Datas ocupadas: {busyRanges.slice(0, 6).map((r) => formatDatePt(r.check_in) + ' a ' + formatDatePt(r.check_out)).join(' · ')}
                {busyRanges.length > 6 ? ' · …' : ''}
              </p>
            )}
            <label className='block text-sm font-medium'>Hóspedes (máx. {room?.capacity ?? 1})
              <input type='number' required min={1} max={room?.capacity ?? 1} value={guests} onChange={(e) => setGuests(Number(e.target.value) || 1)} className={input} />
            </label>
            <label className='block text-sm font-medium'>Nome do hóspede
              <input required value={name} onChange={(e) => setName(e.target.value)} className={input} autoComplete='name' />
            </label>
            <label className='block text-sm font-medium'>E-mail
              <input type='email' required value={email} onChange={(e) => setEmail(e.target.value)} className={input} autoComplete='email' />
            </label>
            <p className='rounded-xl bg-muted/60 px-3 py-2 text-sm'>
              WhatsApp do contacto: <span className='font-semibold'>{formatMzPhone(account.phone)}</span>
              <span className='mt-0.5 block text-xs text-muted-foreground'>O hotel usa este número para confirmar a reserva. Pode alterá-lo no <Link to='/perfil' className='underline'>perfil</Link>.</span>
            </p>

            <div className='rounded-2xl bg-secondary p-4 text-sm'>
              {nights > 0 ? (
                <>
                  <div className='flex justify-between'><span>{nights} noite(s) × {formatMZN(Number(room?.price_per_night ?? 0))}</span></div>
                  <div className='mt-1 flex justify-between text-base font-extrabold'><span>Total estimado</span><span>{formatMZN(total)}</span></div>
                  <p className='mt-2 text-xs text-muted-foreground'>O valor final é confirmado pelo servidor. A reserva fica pendente até o hotel a confirmar.</p>
                </>
              ) : (
                <p className='text-muted-foreground'>Escolha as datas para ver o total.</p>
              )}
            </div>

            <Button type='submit' className='h-12 w-full rounded-full text-base font-bold' disabled={busy || busyQuery.isFetching || !!conflict}>
              {busy ? <><Loader2 className='animate-spin' />A reservar…</> : 'Confirmar reserva'}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
