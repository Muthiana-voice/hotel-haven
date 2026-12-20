import { useCallback, useEffect, useState } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { BellRing, CalendarCheck, CheckCheck, CircleAlert, CircleCheck, Clock3, Info, Loader2, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PushToggle } from '@/components/PushToggle';
import { supabase } from '@/integrations/supabase/client';
import { useAccount } from '@/lib/use-account';
import { requireRole } from '@/lib/auth';
import { toast } from 'sonner';

type Notification = {
  id: string; user_id: string; booking_id: string | null; hotel_id: string | null;
  type: string; title: string; message: string; read_at: string | null; created_at: string;
};

export const Route = createFileRoute('/notificacoes')({
  beforeLoad: () => requireRole(['cliente', 'hotel_admin', 'super_admin']),
  head: () => ({ meta: [{ title: 'Notificações — LUV CONECT' }] }),
  component: NotificationsPage,
});

function relativeTime(value: string) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return 'há poucos segundos';
  if (seconds < 3600) return 'há ' + Math.floor(seconds / 60) + ' min';
  if (seconds < 86400) return 'há ' + Math.floor(seconds / 3600) + ' h';
  if (seconds < 604800) return 'há ' + Math.floor(seconds / 86400) + ' dia(s)';
  return new Date(value).toLocaleDateString('pt-MZ', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function kind(type: string) {
  switch (type) {
    case 'booking_created': return { Icon: CalendarCheck, tone: 'bg-amber-100 text-amber-800' };
    case 'booking_cancelled_by_guest': return { Icon: XCircle, tone: 'bg-muted text-muted-foreground' };
    case 'booking_confirmed': return { Icon: CircleCheck, tone: 'bg-emerald-100 text-emerald-700' };
    case 'booking_rejected': return { Icon: CircleAlert, tone: 'bg-rose-100 text-rose-700' };
    case 'booking_unavailable': return { Icon: CircleAlert, tone: 'bg-orange-100 text-orange-700' };
    case 'booking_cancelled': return { Icon: XCircle, tone: 'bg-muted text-muted-foreground' };
    default: return { Icon: Info, tone: 'bg-primary/10 text-primary' };
  }
}

function NotificationsPage() {
  const { account } = useAccount();
  const navigate = useNavigate();
  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [more, setMore] = useState(true);
  const [busy, setBusy] = useState(false);
  const [unread, setUnread] = useState(0);
  // Notificação aberta a partir de um aviso push (endereço termina em #n-<id>).
  const [focusId, setFocusId] = useState<string | null>(null);

  const load = useCallback(async (reset = false, offset = 0) => {
    if (!account?.id) return;
    setError(false);
    const start = reset ? 0 : offset;
    if (reset) setLoading(true);
    try {
      const { data, error: queryError } = await supabase.from('notifications').select('*').eq('user_id', account.id)
        .order('created_at', { ascending: false }).range(start, start + 49);
      if (queryError) throw queryError;
      const rows = (data ?? []) as Notification[];
      setItems(current => reset ? rows : [...current, ...rows.filter(row => !current.some(old => old.id === row.id))]);
      setMore(rows.length === 50);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [account?.id]);

  const refreshUnread = useCallback(async () => {
    if (!account?.id) return;
    const { count, error: countError } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', account.id).is('read_at', null);
    if (!countError) setUnread(count ?? 0);
  }, [account?.id]);

  useEffect(() => { void load(true); void refreshUnread(); }, [load, refreshUnread]);

  useEffect(() => {
    if (!account?.id) return;
    const channel = supabase.channel('notifications-page-' + account.id)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: 'user_id=eq.' + account.id }, payload => {
        const incoming = payload.new as Notification;
        setItems(current => [incoming, ...current.filter(item => item.id !== incoming.id)]);
        if (!incoming.read_at) setUnread(count => count + 1);
        toast('Nova notificação', { description: incoming.title });
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'notifications', filter: 'user_id=eq.' + account.id }, () => { void refreshUnread(); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [account?.id, refreshUnread]);

  // Lê o #n-<id> do endereço, ao abrir e sempre que mudar (aviso tocado com o site já aberto).
  useEffect(() => {
    const read = () => {
      const match = window.location.hash.match(/^#n-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i);
      setFocusId(match ? match[1] : null);
    };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);

  async function markRead(item: Notification) {
    const readAt = new Date().toISOString();
    const { error: updateError } = await supabase.from('notifications').update({ read_at: readAt }).eq('id', item.id);
    if (updateError) return false;
    setItems(current => current.map(row => row.id === item.id ? { ...row, read_at: readAt } : row));
    setUnread(count => Math.max(0, count - 1));
    return true;
  }

  // Vai até a notificação do aviso, destaca-a e marca-a como lida. Se ainda não estiver na lista, carrega-a.
  useEffect(() => {
    if (!focusId || loading || !account?.id) return;
    const item = items.find(row => row.id === focusId);
    if (!item) {
      void (async () => {
        const { data } = await supabase.from('notifications').select('*').eq('id', focusId).eq('user_id', account.id).maybeSingle();
        if (data) setItems(current => current.some(row => row.id === data.id) ? current : [data as Notification, ...current]);
      })();
      return;
    }
    document.getElementById('n-' + focusId)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (!item.read_at) void markRead(item);
  }, [focusId, items, loading, account?.id]);

  async function openNotification(item: Notification) {
    if (!item.read_at) {
      const ok = await markRead(item);
      if (!ok) { toast.error('Não foi possível marcar a notificação como lida.'); return; }
    }
    if (item.booking_id) {
      const admin = account?.role === 'hotel_admin' || account?.role === 'super_admin';
      await navigate({ to: admin ? '/admin/hotel' : '/reservas', hash: 'booking-' + item.booking_id });
    }
  }

  async function markAll() {
    setBusy(true);
    const { error: rpcError } = await (supabase.rpc as unknown as (name: string) => Promise<{ error: { message: string } | null }>)('mark_all_notifications_read');
    setBusy(false);
    if (rpcError) { toast.error('Não foi possível marcar todas como lidas.'); return; }
    const now = new Date().toISOString();
    setItems(current => current.map(row => row.read_at ? row : { ...row, read_at: now }));
    setUnread(0);
    toast.success('Todas as notificações foram marcadas como lidas.');
  }

  return (
    <main className='mx-auto w-full max-w-4xl px-4 py-7 pb-28 sm:px-6 sm:py-10 md:pb-14'>
      <header className='relative isolate overflow-hidden rounded-[2rem] border bg-hero p-6 shadow-soft sm:p-9'>
        <div aria-hidden='true' className='pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-primary/10 blur-3xl' />
        <div className='relative flex flex-wrap items-end justify-between gap-4'>
          <div><p className='text-[11px] font-extrabold uppercase tracking-[0.16em] text-primary'>LUV CONECT</p><h1 className='mt-2 font-display text-3xl font-extrabold tracking-tight sm:text-4xl'>Notificações</h1><p className='mt-2 text-sm text-muted-foreground'>{unread} por ler</p></div>
          <Button variant='outline' className='rounded-full bg-background/80' disabled={unread === 0 || busy} onClick={() => void markAll()}>{busy ? <Loader2 className='size-4 animate-spin' /> : <CheckCheck className='size-4' />}Marcar todas como lidas</Button>
        </div>
      </header>

      <PushToggle />

      {loading ? <div role='status' className='mt-5 space-y-3'>{[0,1,2].map(i => <div key={i} className='h-28 animate-pulse rounded-2xl border bg-muted/50' />)}<span className='sr-only'>A carregar notificações…</span></div>
      : error ? <div role='alert' className='mt-5 grid place-items-center gap-3 rounded-3xl border border-dashed bg-card px-6 py-14 text-center'><p className='text-sm text-muted-foreground'>Não foi possível carregar as notificações.</p><Button className='rounded-full' onClick={() => void load(true)}>Tentar novamente</Button></div>
      : items.length === 0 ? <div className='mt-5 grid place-items-center gap-3 rounded-3xl border border-dashed bg-card px-6 py-16 text-center'><BellRing className='size-10 text-primary' /><p className='font-semibold'>Ainda não tens notificações</p></div>
      : <div className='mt-5 space-y-3'>{items.map(item => {
        const { Icon, tone } = kind(item.type);
        return <button key={item.id} id={'n-' + item.id} type='button' onClick={() => void openNotification(item)} className={'flex w-full scroll-mt-24 items-start gap-3 rounded-2xl border p-4 text-left shadow-soft transition hover:border-primary/30 sm:gap-4 sm:p-5 ' + (item.read_at ? 'bg-card' : 'bg-primary/[0.045]') + (item.id === focusId ? ' ring-2 ring-primary' : '')}>
          <span className={'grid size-11 shrink-0 place-items-center rounded-2xl ' + tone}><Icon className='size-5' /></span>
          <span className='min-w-0 flex-1'><span className='flex items-start justify-between gap-2'><span className='font-bold leading-snug'>{item.title}</span>{!item.read_at && <span className='mt-1 size-2.5 shrink-0 rounded-full bg-primary' aria-label='Não lida' />}</span><span className='mt-1 block text-sm leading-relaxed text-muted-foreground'>{item.message}</span><span className='mt-3 flex items-center gap-1.5 text-xs text-muted-foreground'><Clock3 className='size-3.5' />{relativeTime(item.created_at)}<span aria-hidden='true'>·</span>{new Date(item.created_at).toLocaleDateString('pt-MZ', { day: '2-digit', month: '2-digit', year: 'numeric' })}</span></span>
        </button>;
      })}</div>}
      {!loading && !error && more && items.length > 0 && <div className='mt-5 text-center'><Button variant='outline' className='rounded-full' onClick={() => void load(false, items.length)}>Carregar mais</Button></div>}
    </main>
  );
}
