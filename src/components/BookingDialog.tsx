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
import { formatMZN } from '@/lib/format';
import { firstConflict, formatDatePt, rangesOverlap, unavailableRangesQuery, type DateRange } from '@/lib/availability';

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

function lastAvailableDateFromRange(range: DateRange): string | null {
  if (range.check_out !== 'infinity') return null;
  const blockedFrom = parseLocalDate(range.check_in);
  if (!blockedFrom) return null;
  blockedFrom.setDate(blockedFrom.getDate() - 1);
  return toISODate(blockedFrom);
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
  if (/overlap|sobrepos|ocupad|indispon|disponibilidade|termina em|limite|already|unavailable/i.test(message)) return 'Este quarto já está reservado para essas datas. Escolha outras datas.';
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
  const [guests, setGuests] = useState('1');
  const [bookingForOther, setBookingForOther] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestWhatsapp, setGuestWhatsapp] = useState('');
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(1);
  const [checkinCalendarOpen, setCheckinCalendarOpen] = useState(false);
  const [checkoutCalendarOpen, setCheckoutCalendarOpen] = useState(false);

  // Cada vez que o diálogo abre, recomeça com as datas da pesquisa e os dados da conta.
  useEffect(() => {
    if (!open) return;
    setCheckin(defaults.checkin ?? '');
    setCheckout(defaults.checkout ?? '');
    setGuests(String(Math.max(1, Math.min(defaults.guests ?? 1, room?.capacity ?? 1))));
    setBookingForOther(false);
    const parts = (account?.name ?? '').trim().split(/\s+/);
    setFirstName(parts.shift() ?? '');
    setLastName(parts.join(' '));
    setEmail(account?.email ?? '');
    setGuestPhone(account?.phone ?? '');
    setGuestWhatsapp(account?.phone ?? '');
    setStep(1);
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
  const guestCount = guests.trim() === '' ? 0 : Number(guests);
  const total = room && nights > 0 ? nights * Number(room.price_per_night) : 0;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!room) return;
    if (!parseLocalDate(checkin) || !parseLocalDate(checkout)) { toast.error('Seleccione datas válidas para a entrada e a saída.'); return; }
    if (checkin < localToday()) { toast.error('A data de entrada não pode ser no passado.'); return; }
    if (nights < 1) { toast.error('A saída tem de ser pelo menos um dia depois da entrada.'); return; }
    if (busyQuery.isFetching) { toast.error('Aguarde pela actualização da disponibilidade.'); return; }
    if (conflict) { const limit = lastAvailableDateFromRange(conflict); toast.error(limit ? 'A disponibilidade deste quarto termina em ' + formatDatePt(limit) + '.' : 'Este quarto já está reservado entre ' + formatDatePt(conflict.check_in) + ' e ' + formatDatePt(conflict.check_out) + '.'); return; }
    if (!Number.isInteger(guestCount) || guestCount < 1 || guestCount > room.capacity) { toast.error('Este quarto aceita até ' + room.capacity + ' hóspedes.'); return; }
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc('create_booking_for_guest', {
        p_room_id: room.id,
        p_check_in: checkin,
        p_check_out: checkout,
        p_guests: guestCount,
        p_booking_for_other: bookingForOther,
        p_guest_first_name: firstName.trim(),
        p_guest_last_name: lastName.trim(),
        p_guest_email: email.trim(),
        p_guest_phone: guestPhone.trim(),
        p_guest_whatsapp: guestWhatsapp.trim(),
        p_special_requests: '',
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

  function continueToGuest() {
    if (!parseLocalDate(checkin) || !parseLocalDate(checkout)) {
      toast.error('Seleccione datas válidas para a entrada e a saída.');
      return;
    }
    if (checkin < localToday() || nights < 1) {
      toast.error('Confirme as datas da sua estadia.');
      return;
    }
    if (busyQuery.isFetching) {
      toast.error('Aguarde pela actualização da disponibilidade.');
      return;
    }
    if (conflict) {
      toast.error('Este quarto não está disponível para todo o período seleccionado.');
      return;
    }
    if (!Number.isInteger(guestCount) || guestCount < 1 || guestCount > (room?.capacity ?? 1)) {
      toast.error('Ajuste o número de hóspedes à capacidade do quarto.');
      return;
    }
    setStep(2);
  }

  function continueToReview() {
    if (!firstName.trim() || !lastName.trim() || !/^\S+@\S+\.\S+$/.test(email.trim()) || !guestPhone.trim() || !guestWhatsapp.trim()) {
      toast.error('Preencha nome, apelido, e-mail, contacto e WhatsApp válidos.');
      return;
    }
    setStep(3);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='luv-booking-dialog max-h-[94vh] max-w-2xl overflow-y-auto rounded-[1.75rem] border-border/70 p-0 shadow-2xl'>
        <div className='border-b bg-gradient-to-r from-primary/[0.08] via-background to-secondary/70 px-5 pb-5 pt-6 sm:px-7'>
          <DialogHeader>
            <DialogTitle className='font-display text-2xl font-extrabold tracking-tight sm:text-3xl'>Reserve a sua estadia</DialogTitle>
          </DialogHeader>
          <p className='mt-1 text-sm text-muted-foreground'>{room?.name ?? 'Quarto seleccionado'} · {hotelName}</p>
          <div className='mt-6 grid grid-cols-3 gap-2' aria-label={'Etapa ' + step + ' de 3'}>
            {[
              { number: 1, label: 'Estadia' },
              { number: 2, label: 'Hóspede' },
              { number: 3, label: 'Revisão' },
            ].map((item) => (
              <div key={item.number} className='space-y-2'>
                <div className={'h-1.5 rounded-full ' + (step >= item.number ? 'bg-primary' : 'bg-border')} />
                <p className={'text-xs font-semibold ' + (step === item.number ? 'text-primary' : step > item.number ? 'text-foreground' : 'text-muted-foreground')}>
                  <span className='mr-1'>{String(item.number).padStart(2, '0')}</span>{item.label}
                </p>
              </div>
            ))}
          </div>
        </div>

        {loading ? (
          <p className='py-12 text-center text-muted-foreground'>A carregar os seus dados…</p>
        ) : !account ? (
          <div className='grid gap-3 px-6 py-10 text-center'>
            <p className='font-semibold'>Entre para reservar</p>
            <p className='text-sm text-muted-foreground'>Com a sua conta poderá acompanhar o estado e o código da reserva.</p>
            <Button asChild className='rounded-full'><Link to='/auth'>Entrar ou criar conta</Link></Button>
          </div>
        ) : account.needsProfile ? (
          <div className='grid gap-3 px-6 py-10 text-center'>
            <p className='font-semibold'>Complete o seu perfil para reservar</p>
            <p className='text-sm text-muted-foreground'>Precisamos do seu nome e WhatsApp para que o hotel possa tratar da reserva.</p>
            <Button asChild className='rounded-full'>
              <Link to='/completar-perfil' search={{ next: typeof window === 'undefined' ? undefined : window.location.pathname + window.location.search }}>Completar perfil</Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} className='px-5 pb-6 pt-5 sm:px-7'>
            {step === 1 && (
              <div className='space-y-5'>
                <div>
                  <p className='text-sm font-bold text-foreground'>Quando pretende ficar?</p>
                  <p className='mt-1 text-xs text-muted-foreground'>Escolha as datas e o número de pessoas para a estadia.</p>
                </div>
                <div className='grid gap-3 sm:grid-cols-2'>
                  <div className='space-y-1.5'>
                    <span className='block text-sm font-medium'>Entrada</span>
                    <Popover open={checkinCalendarOpen} onOpenChange={setCheckinCalendarOpen}>
                      <PopoverTrigger asChild>
                        <Button type='button' variant='outline' aria-label={'Data de entrada: ' + displayDate(checkin)} className='h-12 w-full justify-start rounded-xl border bg-muted/40 px-3 text-left font-normal hover:bg-muted'>
                          <CalendarDays className='mr-2 size-4 text-primary' />
                          <span className={checkin ? 'text-foreground' : 'text-muted-foreground'}>{displayDate(checkin)}</span>
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent align='start' className='w-auto p-2'>
                        <Calendar mode='single' selected={checkinDate} onSelect={(date) => {
                          if (!date) return;
                          const next = toISODate(date);
                          setCheckin(next);
                          if (checkout && checkout <= next) setCheckout('');
                          setCheckinCalendarOpen(false);
                        }} disabled={(date) => {
                          const day = toISODate(date);
                          return day < today || busyRanges.some((range) => day >= range.check_in && day < range.check_out);
                        }} captionLayout='dropdown' startMonth={todayDate} endMonth={new Date(todayDate.getFullYear() + 5, 11, 1)} />
                      </PopoverContent>
                    </Popover>
                  </div>
                  <div className='space-y-1.5'>
                    <span className='block text-sm font-medium'>Saída</span>
                    <Popover open={checkoutCalendarOpen} onOpenChange={setCheckoutCalendarOpen}>
                      <PopoverTrigger asChild>
                        <Button type='button' variant='outline' aria-label={'Data de saída: ' + displayDate(checkout)} className='h-12 w-full justify-start rounded-xl border bg-muted/40 px-3 text-left font-normal hover:bg-muted'>
                          <CalendarDays className='mr-2 size-4 text-primary' />
                          <span className={checkout ? 'text-foreground' : 'text-muted-foreground'}>{displayDate(checkout)}</span>
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent align='start' className='w-auto p-2'>
                        <Calendar mode='single' selected={parseLocalDate(checkout)} onSelect={(date) => {
                          if (!date) return;
                          setCheckout(toISODate(date));
                          setCheckoutCalendarOpen(false);
                        }} disabled={(date) => {
                          const day = toISODate(date);
                          if (day < toISODate(checkoutMin)) return true;
                          return !!checkin && busyRanges.some((range) => rangesOverlap(checkin, day, range.check_in, range.check_out));
                        }} captionLayout='dropdown' startMonth={checkinDate ?? todayDate} endMonth={new Date(Math.max(todayDate.getFullYear(), checkinDate?.getFullYear() ?? todayDate.getFullYear()) + 5, 11, 1)} />
                      </PopoverContent>
                    </Popover>
                  </div>
                </div>
                {busyQuery.isFetching && <p role='status' className='rounded-xl bg-muted/70 px-3 py-2 text-xs text-muted-foreground'>A actualizar a disponibilidade deste quarto…</p>}
                {busyQuery.isError && <p role='alert' className='rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950'>Não foi possível actualizar o calendário. A disponibilidade será confirmada novamente pelo servidor. <button type='button' onClick={() => void busyQuery.refetch()} className='ml-1 font-bold underline'>Tentar novamente</button></p>}
                {conflict && <p role='alert' className='rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive'>Este quarto já está reservado entre {formatDatePt(conflict.check_in)} e {formatDatePt(conflict.check_out)}. Escolha outras datas.</p>}
                <div className='rounded-2xl border bg-card p-4'>
                  <label className='block text-sm font-semibold'>Número de hóspedes
                    <input type='number' required min={1} max={room?.capacity ?? 1} step={1} value={guests} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setGuests(e.target.value)} className={input} aria-label='Número de hóspedes' />
                  </label>
                  <p className='mt-2 text-xs text-muted-foreground'>Este quarto recebe até {room?.capacity ?? 1} {room?.capacity === 1 ? 'hóspede' : 'hóspedes'}.</p>
                </div>
                <div className='rounded-2xl bg-secondary/70 p-4'>
                  <div className='flex items-center justify-between gap-3 text-sm'>
                    <span className='text-muted-foreground'>Preço por noite</span>
                    <strong>{formatMZN(Number(room?.price_per_night ?? 0))}</strong>
                  </div>
                  <div className='mt-2 flex items-end justify-between gap-3'>
                    <span className='text-sm text-muted-foreground'>{nights > 0 ? nights + (nights === 1 ? ' noite' : ' noites') : 'Seleccione as datas'}</span>
                    <strong className='font-display text-xl text-primary'>{nights > 0 ? formatMZN(total) : '—'}</strong>
                  </div>
                  <p className='mt-2 text-[11px] text-muted-foreground'>Estimativa da estadia. O valor definitivo é validado pelo servidor.</p>
                </div>
                <Button type='button' onClick={continueToGuest} className='h-12 w-full rounded-full text-base font-bold' disabled={busyQuery.isFetching || !!conflict}>
                  Continuar <span aria-hidden='true'>→</span>
                </Button>
              </div>
            )}

            {step === 2 && (
              <div className='space-y-5'>
                <div>
                  <p className='text-sm font-bold'>Para quem é esta reserva?</p>
                  <p className='mt-1 text-xs text-muted-foreground'>Os dados abaixo serão enviados ao hotel como dados do hóspede.</p>
                </div>
                <div className='grid grid-cols-2 gap-2 rounded-2xl border bg-muted/30 p-2'>
                  <Button type='button' variant={!bookingForOther ? 'default' : 'outline'} className='rounded-xl' onClick={() => {
                    setBookingForOther(false);
                    const parts = (account.name ?? '').trim().split(/\s+/);
                    setFirstName(parts.shift() ?? '');
                    setLastName(parts.join(' '));
                    setEmail(account.email ?? '');
                    setGuestPhone(account.phone ?? '');
                    setGuestWhatsapp(account.phone ?? '');
                  }}>Para mim</Button>
                  <Button type='button' variant={bookingForOther ? 'default' : 'outline'} className='rounded-xl' onClick={() => {
                    setBookingForOther(true);
                    setFirstName('');
                    setLastName('');
                    setEmail('');
                    setGuestPhone('');
                    setGuestWhatsapp('');
                  }}>Para outra pessoa</Button>
                </div>
                <div className='grid gap-3 sm:grid-cols-2'>
                  <label className='block text-sm font-medium'>Nome
                    <input required value={firstName} onChange={(e) => setFirstName(e.target.value)} className={input} autoComplete='given-name' />
                  </label>
                  <label className='block text-sm font-medium'>Apelido
                    <input required value={lastName} onChange={(e) => setLastName(e.target.value)} className={input} autoComplete='family-name' />
                  </label>
                </div>
                <label className='block text-sm font-medium'>E-mail
                  <input type='email' required value={email} onChange={(e) => setEmail(e.target.value)} className={input} autoComplete='email' />
                </label>
                <div className='grid gap-3 sm:grid-cols-2'>
                  <label className='block text-sm font-medium'>Contacto telefónico
                    <input type='tel' required value={guestPhone} onChange={(e) => setGuestPhone(e.target.value)} className={input} autoComplete='tel' />
                  </label>
                  <label className='block text-sm font-medium'>WhatsApp
                    <input type='tel' required value={guestWhatsapp} onChange={(e) => setGuestWhatsapp(e.target.value)} className={input} autoComplete='tel' />
                  </label>
                </div>
                {!bookingForOther && <p className='text-xs text-muted-foreground'>Os dados foram preenchidos a partir do seu perfil. Pode corrigi-los aqui sem alterar os dados guardados na sua conta.</p>}
                <div className='flex gap-3'>
                  <Button type='button' variant='outline' onClick={() => setStep(1)} className='h-12 flex-1 rounded-full'>Voltar</Button>
                  <Button type='button' onClick={continueToReview} className='h-12 flex-[2] rounded-full text-base font-bold'>Rever reserva →</Button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className='space-y-5'>
                <div>
                  <p className='text-sm font-bold'>Confirme os detalhes antes de enviar</p>
                  <p className='mt-1 text-xs text-muted-foreground'>O pedido só fica confirmado depois da resposta do hotel.</p>
                </div>
                <div className='overflow-hidden rounded-2xl border'>
                  <div className='bg-muted/50 p-4'>
                    <p className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>A sua estadia</p>
                    <p className='mt-1 font-display text-xl font-extrabold'>{hotelName}</p>
                    <p className='text-sm text-muted-foreground'>{room?.name}</p>
                  </div>
                  <div className='grid grid-cols-2 gap-3 p-4 text-sm'>
                    <div><p className='text-xs text-muted-foreground'>Entrada</p><strong>{displayDate(checkin)}</strong></div>
                    <div><p className='text-xs text-muted-foreground'>Saída</p><strong>{displayDate(checkout)}</strong></div>
                    <div><p className='text-xs text-muted-foreground'>Hóspedes</p><strong>{guestCount}</strong></div>
                    <div><p className='text-xs text-muted-foreground'>Duração</p><strong>{nights} {nights === 1 ? 'noite' : 'noites'}</strong></div>
                  </div>
                  <div className='border-t p-4 text-sm'>
                    <p className='text-xs font-semibold uppercase tracking-wider text-muted-foreground'>Dados do hóspede</p>
                    <p className='mt-1 font-semibold'>{firstName} {lastName}</p>
                    <p className='text-muted-foreground'>{email}</p>
                    <p className='text-muted-foreground'>Contacto: {guestPhone}</p>
                    <p className='text-muted-foreground'>WhatsApp: {guestWhatsapp}</p>
                    <p className='mt-1 text-xs text-muted-foreground'>{bookingForOther ? 'Reserva feita para outra pessoa' : 'Reserva feita para si'}</p>
                  </div>
                  <div className='border-t bg-secondary/60 p-4'>
                    <div className='flex justify-between text-sm'><span className='text-muted-foreground'>Preço por noite</span><strong>{formatMZN(Number(room?.price_per_night ?? 0))}</strong></div>
                    <div className='mt-2 flex justify-between text-base'><span className='font-semibold'>Total estimado</span><strong className='font-display text-2xl text-primary'>{formatMZN(total)}</strong></div>
                  </div>
                </div>
                <div className='rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs leading-relaxed text-emerald-900'>
                  <p className='font-semibold'>Reserva segura e preço transparente</p>
                  <p className='mt-1'>A LUV CONECT volta a verificar a disponibilidade e o preço no momento do envio. O pedido ficará pendente até o hotel confirmar.</p>
                </div>
                <div className='flex gap-3'>
                  <Button type='button' variant='outline' onClick={() => setStep(2)} className='h-12 flex-1 rounded-full'>Voltar</Button>
                  <Button type='submit' className='h-12 flex-[2] rounded-full text-base font-bold shadow-soft' disabled={busy || busyQuery.isFetching || !!conflict}>
                    {busy ? <><Loader2 className='animate-spin' />A enviar…</> : 'Enviar pedido de reserva'}
                  </Button>
                </div>
              </div>
            )}
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
