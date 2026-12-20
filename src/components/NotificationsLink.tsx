import { useEffect, useId, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Bell } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAccount } from '@/lib/use-account';

export function NotificationsLink({ compact = false, bottomNav = false, menu = false, onClick }: { compact?: boolean; bottomNav?: boolean; menu?: boolean; onClick?: () => void }) {
  const { account } = useAccount();
  const [unread, setUnread] = useState(0);
  // Este componente aparece em vários sítios ao mesmo tempo (cabeçalho, menu, barra inferior).
  // O Supabase reutiliza canais com o mesmo nome, e adicionar um ouvinte a um canal já subscrito
  // lança erro e deixa o site inteiro em "Não foi possível carregar esta página".
  // Por isso cada instância usa um nome de canal próprio.
  const instanceId = useId();

  useEffect(() => {
    if (!account?.id) { setUnread(0); return; }
    let active = true;
    const refresh = async () => {
      const { count, error } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', account.id).is('read_at', null);
      if (!error && active) setUnread(count ?? 0);
    };
    void refresh();
    const channel = supabase.channel('notifications-menu-' + account.id + '-' + instanceId.replace(/[^a-zA-Z0-9]/g, ''))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: 'user_id=eq.' + account.id }, () => { void refresh(); })
      .subscribe();
    return () => { active = false; void supabase.removeChannel(channel); };
  }, [account?.id, instanceId]);

  if (!account) return null;
  return (
    <Link to='/notificacoes' aria-label={unread ? 'Notificações, ' + unread + ' por ler' : 'Notificações'} onClick={onClick} className={bottomNav ? 'relative flex min-h-14 w-full flex-col items-center justify-center gap-0.5 rounded-2xl border border-transparent px-1 text-[11px] font-semibold text-muted-foreground transition-colors hover:bg-muted' : menu ? 'relative flex h-12 w-full items-center gap-3 rounded-xl px-3 text-[15px] font-semibold transition hover:bg-muted' : compact ? 'relative inline-flex size-10 items-center justify-center rounded-full border bg-card text-foreground transition hover:bg-muted' : 'relative inline-flex h-10 items-center gap-2 rounded-full border bg-card px-3 text-xs font-bold text-foreground transition hover:bg-muted'}>
      <Bell className={compact ? 'size-5' : 'size-4'} />
      {bottomNav ? <span>Notificações</span> : !compact && <span>Notificações</span>}
      {unread > 0 && <span className='absolute -right-1 -top-1 grid min-w-[18px] place-items-center rounded-full bg-destructive px-1 text-[10px] font-extrabold leading-[18px] text-destructive-foreground'>{unread > 9 ? '9+' : unread}</span>}
    </Link>
  );
}
