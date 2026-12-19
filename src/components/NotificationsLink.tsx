import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Bell } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAccount } from '@/lib/use-account';

export function NotificationsLink({ compact = false }: { compact?: boolean }) {
  const { account } = useAccount();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!account?.id) { setUnread(0); return; }
    let active = true;
    const refresh = async () => {
      const { count, error } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', account.id).is('read_at', null);
      if (!error && active) setUnread(count ?? 0);
    };
    void refresh();
    const channel = supabase.channel('notifications-menu-' + account.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: 'user_id=eq.' + account.id }, () => { void refresh(); })
      .subscribe();
    return () => { active = false; void supabase.removeChannel(channel); };
  }, [account?.id]);

  if (!account) return null;
  return (
    <Link to='/notificacoes' aria-label={unread ? 'Notificações, ' + unread + ' por ler' : 'Notificações'} className={compact ? 'relative inline-flex size-10 items-center justify-center rounded-full border bg-card text-foreground transition hover:bg-muted' : 'relative inline-flex h-10 items-center gap-2 rounded-full border bg-card px-3 text-xs font-bold text-foreground transition hover:bg-muted'}>
      <Bell className={compact ? 'size-5' : 'size-4'} />
      {!compact && <span className='hidden xl:inline'>Notificações</span>}
      {unread > 0 && <span className='absolute -right-1 -top-1 grid min-w-[18px] place-items-center rounded-full bg-destructive px-1 text-[10px] font-extrabold leading-[18px] text-destructive-foreground'>{unread > 9 ? '9+' : unread}</span>}
    </Link>
  );
}
