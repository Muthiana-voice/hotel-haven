import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { useAccount } from '@/lib/use-account';
import { formatMZN } from '@/lib/format';

const db = supabase as any;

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

function nightsBetween(checkin: string, checkout: string): number {
  if (!checkin || !checkout) return 0;
  return Math.round((Date.parse(checkout) - Date.parse(checkin)) / 86400000);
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

  // Cada vez que o diálogo abre, recomeça com as datas da pesquisa e os dados da conta.
  useEffect(() => {
    if (!open) return;
    setCheckin(defaults.checkin ?? '');
    setCheckout(defaults.checkout ?? '');
    setGuests(Math.max(1, Math.min(defaults.guests ?? 1, room?.capacity ?? 1)));
    setName(account?.name ?? '');
    setEmail(account?.email ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, room?.id]);

  const nights = nightsBetween(checkin, checkout);
  const total = room && nights > 0 ? nights * Number(room.price_per_night) : 0;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!room) return;
    if (checkin < localToday()) { toast.error('A data de entrada não pode ser no passado.'); return; }
    if (nights < 1) { toast.error('A saída tem de ser depois da entrada.'); return; }
    if (guests < 1 || guests > room.capacity) { toast.error('Este quarto aceita até ' + room.capacity + ' hóspedes.'); return; }
    setBusy(true);
    try {
      const { data, error } = await db.rpc('create_booking', {
        p_room_id: room.id,
        p_check_in: checkin,
        p_check_out: checkout,
        p_guests: guests,
        p_guest_name: name.trim(),
        p_guest_email: email.trim(),
      });
      if (error) throw new Error(error.message);
      const row = Array.isArray(data) ? data[0] : data;
      const code = row?.id ? String(row.id).slice(0, 8).toUpperCase() : '';
      toast.success(code ? 'Reserva criada. Código: ' + code : 'Reserva criada.');
      void queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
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
        ) : (
          <form onSubmit={submit} className='space-y-4'>
            <div className='grid grid-cols-2 gap-3'>
              <label className='block text-sm font-medium'>Entrada
                <input type='date' required min={localToday()} value={checkin} onChange={(e) => setCheckin(e.target.value)} className={input} />
              </label>
              <label className='block text-sm font-medium'>Saída
                <input type='date' required min={checkin || localToday()} value={checkout} onChange={(e) => setCheckout(e.target.value)} className={input} />
              </label>
            </div>
            <label className='block text-sm font-medium'>Hóspedes (máx. {room?.capacity ?? 1})
              <input type='number' required min={1} max={room?.capacity ?? 1} value={guests} onChange={(e) => setGuests(Number(e.target.value) || 1)} className={input} />
            </label>
            <label className='block text-sm font-medium'>Nome do hóspede
              <input required value={name} onChange={(e) => setName(e.target.value)} className={input} autoComplete='name' />
            </label>
            <label className='block text-sm font-medium'>E-mail
              <input type='email' required value={email} onChange={(e) => setEmail(e.target.value)} className={input} autoComplete='email' />
            </label>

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

            <Button type='submit' className='h-12 w-full rounded-full text-base font-bold' disabled={busy}>
              {busy ? <><Loader2 className='animate-spin' />A reservar…</> : 'Confirmar reserva'}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
