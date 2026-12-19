import { createFileRoute, Link } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useAccount } from '@/lib/use-account';
import { STATUS_HINT, guestCanCancel, type BookingStatus } from '@/lib/booking-status';
import { formatMZN } from '@/lib/format';
import { cn } from '@/lib/utils';

const STATUS: Record<BookingStatus, { label: string; tone: string }> = {
  pending: { label: 'Pendente', tone: 'bg-secondary text-secondary-foreground' },
  confirmed: { label: 'Confirmada', tone: 'bg-success-soft text-success-ink' },
  cancelled: { label: 'Cancelada', tone: 'bg-muted text-muted-foreground' },
  completed: { label: 'Concluída', tone: 'bg-violet-soft text-violet-ink' },
  rejected: { label: 'Recusada', tone: 'bg-destructive/10 text-destructive' },
  unavailable: { label: 'Sem disponibilidade', tone: 'bg-muted text-muted-foreground' },
};

const formatDate = (value: string) => new Date(value + 'T00:00:00').toLocaleDateString('pt-MZ', { day: '2-digit', month: 'short', year: 'numeric' });

export const Route = createFileRoute('/reservas')({
  head: () => ({ meta: [{ title: 'Minhas reservas — LUV CONECT' }] }),
  component: ReservationsPage,
});

function ReservationsPage() {
  const { loading, account } = useAccount();
  const queryClient = useQueryClient();

  const { data: bookings, isPending, isError, refetch } = useQuery({
    queryKey: ['my-bookings', account?.email ?? ''],
    enabled: !!account,
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return [];
      const { data, error } = await supabase
        .from('bookings')
        .select('id, check_in, check_out, guests, total_amount, status, created_at, booking_for_other, guest_name, guest_first_name, guest_last_name, guest_email, guest_phone, guest_whatsapp, hotels(name, city), rooms(name)')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });

  const cancel = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('bookings').update({ status: 'cancelled' }).eq('id', id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success('Reserva cancelada.');
      void queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Não foi possível cancelar a reserva.'),
  });

  function askCancel(id: string) {
    if (window.confirm('Cancelar a reserva ' + id.slice(0, 8).toUpperCase() + '?')) cancel.mutate(id);
  }

  return (
    <main className='luv-content-page mx-auto w-full max-w-5xl px-4 py-8 pb-28 sm:px-6 sm:py-12 md:pb-14'>
      <header className='relative isolate overflow-hidden rounded-[2rem] border bg-hero p-6 shadow-soft sm:p-9'>
        <div aria-hidden='true' className='pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-primary/10 blur-3xl' />
        <div className='relative'>
          <p className='text-[11px] font-extrabold uppercase tracking-[0.16em] text-primary'>A sua viagem, sempre consigo</p>
          <h1 className='mt-2 font-display text-3xl font-extrabold tracking-tight sm:text-4xl'>Minhas reservas</h1>
          <p className='mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground'>Consulte os detalhes, acompanhe confirmações e gira os seus pedidos de alojamento.</p>
        </div>
      </header>

      {loading ? (
        <p className='mt-6 text-muted-foreground'>A carregar…</p>
      ) : !account ? (
        <div className='mt-5 grid place-items-center gap-3 rounded-[1.75rem] border border-dashed bg-card px-6 py-16 text-center shadow-soft'>
          <CalendarCheck className='size-10 text-primary' />
          <p className='font-semibold'>Entre para acompanhar as suas reservas</p>
          <p className='text-sm text-muted-foreground'>Com a conta guarda os códigos de reserva e os recibos num só lugar.</p>
          <Button asChild className='mt-2 rounded-full'><Link to='/auth'>Entrar ou criar conta</Link></Button>
        </div>
      ) : isPending ? (
        <div role='status' className='mt-5 space-y-3'>
          {[0, 1, 2].map((i) => <div key={i} className='h-28 animate-pulse rounded-2xl border bg-muted/50' />)}
          <span className='sr-only'>A carregar reservas…</span>
        </div>
      ) : isError ? (
        <div role='alert' className='mt-5 grid place-items-center gap-3 rounded-[1.75rem] border border-dashed bg-card px-6 py-14 text-center shadow-soft'>
          <p className='text-muted-foreground'>Não foi possível carregar as suas reservas.</p>
          <Button className='rounded-full' onClick={() => void refetch()}>Tentar novamente</Button>
        </div>
      ) : bookings.length === 0 ? (
        <div className='mt-5 grid place-items-center gap-3 rounded-[1.75rem] border border-dashed bg-card px-6 py-16 text-center shadow-soft'>
          <CalendarCheck className='size-10 text-primary' />
          <p className='font-semibold'>Ainda não tem reservas</p>
          <p className='text-sm text-muted-foreground'>As suas reservas e códigos vão aparecer aqui.</p>
          <Button asChild className='mt-2 rounded-full'><Link to='/' search={{}}>Explorar hotéis</Link></Button>
        </div>
      ) : (
        <ul className='mt-5 space-y-3'>
          {bookings.map((b) => {
            const status = STATUS[b.status as BookingStatus] ?? STATUS.pending;
            const canCancel = guestCanCancel(b.status);
            const hint = STATUS_HINT[b.status as BookingStatus];
            return (
              <li id={'booking-' + b.id} key={b.id} className='scroll-mt-24 rounded-[1.5rem] border bg-card p-4 shadow-soft sm:p-5'>
                <div className='flex flex-wrap items-start justify-between gap-2'>
                  <div className='min-w-0'>
                    <p className='truncate font-bold'>{b.hotels?.name ?? 'Hotel'}</p>
                    <p className='text-sm text-muted-foreground'>{[b.rooms?.name, b.hotels?.city].filter(Boolean).join(' · ')}</p>
                  </div>
                  <span className={cn('rounded-full px-3 py-1 text-xs font-bold', status.tone)}>{status.label}</span>
                </div>
                <dl className='mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4'>
                  <div><dt className='text-xs text-muted-foreground'>Entrada</dt><dd className='font-medium'>{formatDate(b.check_in)}</dd></div>
                  <div><dt className='text-xs text-muted-foreground'>Saída</dt><dd className='font-medium'>{formatDate(b.check_out)}</dd></div>
                  <div><dt className='text-xs text-muted-foreground'>Hóspedes</dt><dd className='font-medium'>{b.guests}</dd></div>
                  <div><dt className='text-xs text-muted-foreground'>Total</dt><dd className='font-extrabold'>{formatMZN(Number(b.total_amount))}</dd></div>
                </dl>
                <div className='mt-3 rounded-xl border bg-muted/30 p-3'>
                  <p className='text-xs font-semibold uppercase tracking-wide text-muted-foreground'>Dados do hóspede</p>
                  <p className='mt-1 font-semibold'>{b.guest_name}</p>
                  {b.booking_for_other && <p className='text-xs font-medium text-sky-700'>Reserva feita para outra pessoa</p>}
                  {b.guest_email && <p className='text-sm text-muted-foreground'>{b.guest_email}</p>}
                  {b.guest_phone && <p className='text-sm text-muted-foreground'>Contacto: {b.guest_phone}</p>}
                  {b.guest_whatsapp && <p className='text-sm text-muted-foreground'>WhatsApp: {b.guest_whatsapp}</p>}
                </div>
                {hint && <p className='mt-3 rounded-xl bg-muted/60 px-3 py-2 text-sm text-muted-foreground'>{hint}</p>}
                <div className='mt-3 flex items-center justify-between gap-2'>
                  <span className='text-xs text-muted-foreground'>Código: <span className='font-mono font-semibold text-foreground'>{b.id.slice(0, 8).toUpperCase()}</span></span>
                  {canCancel && (
                    <Button type='button' variant='outline' size='sm' className='rounded-full' disabled={cancel.isPending} onClick={() => askCancel(b.id)}>
                      Cancelar reserva
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
