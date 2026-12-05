import { createFileRoute, Link } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useAccount } from '@/lib/use-account';
import { formatMZN } from '@/lib/format';
import { cn } from '@/lib/utils';

const db = supabase as any;

type Booking = {
  id: string;
  check_in: string;
  check_out: string;
  guests: number;
  total_amount: number | string;
  status: 'pending' | 'confirmed' | 'cancelled' | 'completed';
  created_at: string;
  hotels: { name: string; city: string } | null;
  rooms: { name: string } | null;
};

const STATUS: Record<Booking['status'], { label: string; tone: string }> = {
  pending: { label: 'Pendente', tone: 'bg-secondary text-secondary-foreground' },
  confirmed: { label: 'Confirmada', tone: 'bg-success-soft text-success-ink' },
  cancelled: { label: 'Cancelada', tone: 'bg-muted text-muted-foreground' },
  completed: { label: 'Concluída', tone: 'bg-violet-soft text-violet-ink' },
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
    queryFn: async (): Promise<Booking[]> => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return [];
      const { data, error } = await db
        .from('bookings')
        .select('id, check_in, check_out, guests, total_amount, status, created_at, hotels(name, city), rooms(name)')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });
      if (error) throw new Error(error.message);
      return (data ?? []) as Booking[];
    },
  });

  const cancel = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await db.from('bookings').update({ status: 'cancelled' }).eq('id', id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success('Reserva cancelada.');
      void queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Não foi possível cancelar a reserva.'),
  });

  function askCancel(booking: Booking) {
    if (window.confirm('Cancelar a reserva ' + booking.id.slice(0, 8).toUpperCase() + '?')) cancel.mutate(booking.id);
  }

  return (
    <main className='mx-auto max-w-2xl px-4 py-8'>
      <h1 className='font-display text-3xl font-extrabold tracking-tight'>Minhas reservas</h1>

      {loading ? (
        <p className='mt-6 text-muted-foreground'>A carregar…</p>
      ) : !account ? (
        <div className='mt-6 grid place-items-center gap-3 rounded-3xl border border-dashed bg-card px-6 py-16 text-center'>
          <CalendarCheck className='size-10 text-primary' />
          <p className='font-semibold'>Entre para acompanhar as suas reservas</p>
          <p className='text-sm text-muted-foreground'>Com a conta guarda os códigos de reserva e os recibos num só lugar.</p>
          <Button asChild className='mt-2 rounded-full'><Link to='/auth'>Entrar ou criar conta</Link></Button>
        </div>
      ) : isPending ? (
        <div role='status' className='mt-6 space-y-3'>
          {[0, 1, 2].map((i) => <div key={i} className='h-28 animate-pulse rounded-2xl border bg-muted/50' />)}
          <span className='sr-only'>A carregar reservas…</span>
        </div>
      ) : isError ? (
        <div role='alert' className='mt-6 grid place-items-center gap-3 rounded-3xl border border-dashed px-6 py-14 text-center'>
          <p className='text-muted-foreground'>Não foi possível carregar as suas reservas.</p>
          <Button className='rounded-full' onClick={() => void refetch()}>Tentar novamente</Button>
        </div>
      ) : bookings.length === 0 ? (
        <div className='mt-6 grid place-items-center gap-3 rounded-3xl border border-dashed bg-card px-6 py-16 text-center'>
          <CalendarCheck className='size-10 text-primary' />
          <p className='font-semibold'>Ainda não tem reservas</p>
          <p className='text-sm text-muted-foreground'>As suas reservas e códigos vão aparecer aqui.</p>
          <Button asChild className='mt-2 rounded-full'><Link to='/' search={{}}>Explorar hotéis</Link></Button>
        </div>
      ) : (
        <ul className='mt-6 space-y-3'>
          {bookings.map((b) => {
            const status = STATUS[b.status] ?? STATUS.pending;
            const canCancel = b.status === 'pending' || b.status === 'confirmed';
            return (
              <li key={b.id} className='rounded-2xl border bg-card p-4 shadow-soft'>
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
                <div className='mt-3 flex items-center justify-between gap-2'>
                  <span className='text-xs text-muted-foreground'>Código: <span className='font-mono font-semibold text-foreground'>{b.id.slice(0, 8).toUpperCase()}</span></span>
                  {canCancel && (
                    <Button type='button' variant='outline' size='sm' className='rounded-full' disabled={cancel.isPending} onClick={() => askCancel(b)}>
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
