import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, MessageCircle, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import {
  ACCOUNT_STATUS_LABEL,
  isAccountStatus,
  sanitizeSearch,
  statusTargets,
  type AccountStatus,
} from '@/lib/account-status';
import { formatMzPhone, whatsappLink } from '@/lib/phone';

type Role = 'cliente' | 'hotel_admin' | 'super_admin';

type UserRow = {
  id: string;
  email: string | null;
  full_name: string | null;
  phone: string | null;
  role: string;
  account_status: string;
  created_at: string | null;
};

const ROLE_LABEL: Record<Role, string> = { cliente: 'Cliente', hotel_admin: 'Gestor de hotel', super_admin: 'Administrador geral' };
const STATUS_BADGE: Record<AccountStatus, string> = {
  active: 'bg-emerald-100 text-emerald-900',
  suspended: 'bg-amber-100 text-amber-900',
  blocked: 'bg-rose-100 text-rose-900',
};
const ACTION_LABEL: Record<AccountStatus, string> = { active: 'Reativar', suspended: 'Suspender', blocked: 'Bloquear' };
const PAGE = 100;

/** Lista de utilizadores com pesquisa, mudança de cargo e suspensão/bloqueio de contas. */
export function UsersPanel({ currentUserId, onChanged }: { currentUserId: string; onChanged?: () => Promise<void> | void }) {
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<UserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const request = useRef(0);

  // Espera um instante depois de escrever antes de pesquisar.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(sanitizeSearch(text)), 300);
    return () => clearTimeout(timer);
  }, [text]);

  const load = useCallback(async () => {
    const id = ++request.current;
    setLoading(true);
    let q = supabase
      .from('profiles')
      .select('id, email, full_name, phone, role, account_status, created_at', { count: 'exact' })
      .order('created_at', { ascending: false })
      .limit(PAGE);
    if (query) q = q.or('full_name.ilike.%' + query + '%,email.ilike.%' + query + '%,phone.ilike.%' + query + '%');
    const { data, error, count } = await q;
    if (id !== request.current) return; // chegou uma pesquisa mais recente
    if (error) toast.error('Não foi possível carregar os utilizadores: ' + error.message);
    else { setRows(data ?? []); setTotal(count ?? data?.length ?? 0); }
    setLoading(false);
  }, [query]);

  useEffect(() => { void load(); }, [load]);

  async function refresh() {
    await load();
    await onChanged?.();
  }

  async function changeRole(user: UserRow, role: Role) {
    if (user.role === 'super_admin' && !window.confirm('Está a retirar o cargo de administrador geral a esta conta. Continuar?')) return;
    setBusyId(user.id);
    try {
      const { data, error } = await supabase.from('profiles').update({ role }).eq('id', user.id).select('id');
      if (error) throw new Error(error.message);
      if (!data || data.length === 0) throw new Error('Não foi possível alterar o cargo.');
      toast.success('Cargo actualizado.');
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível alterar o cargo.');
    } finally { setBusyId(null); }
  }

  async function changeStatus(user: UserRow, status: AccountStatus) {
    const name = user.full_name || user.email || 'esta conta';
    const question: Record<AccountStatus, string> = {
      active: 'Reativar ' + name + '?',
      suspended: 'Suspender ' + name + '? A pessoa deixa de entrar e de reservar até ser reativada.',
      blocked: 'Bloquear ' + name + '? A pessoa deixa de entrar e de reservar.',
    };
    if (!window.confirm(question[status])) return;
    setBusyId(user.id);
    try {
      const { error } = await supabase.rpc('set_account_status', { p_user: user.id, p_status: status });
      if (error) throw new Error(error.message);
      toast.success('Conta ' + ACCOUNT_STATUS_LABEL[status].toLowerCase() + '.');
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível alterar o estado da conta.');
    } finally { setBusyId(null); }
  }

  return (
    <section className='rounded-2xl border bg-card p-5 sm:p-7'>
      <div className='mb-4 flex flex-wrap items-center justify-between gap-3'>
        <h2 className='text-xl font-semibold'>Utilizadores</h2>
        <span className='text-sm text-muted-foreground'>{loading ? 'A carregar…' : total + ' resultado(s)'}</span>
      </div>

      <label className='relative mb-4 block'>
        <span className='sr-only'>Pesquisar utilizadores</span>
        <Search className='pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
        <input
          type='search'
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder='Pesquisar por nome, e-mail ou WhatsApp'
          className='h-11 w-full rounded-lg border bg-background pl-9 pr-3'
          autoComplete='off'
        />
      </label>

      {loading && rows.length === 0 ? (
        <div className='grid place-items-center py-8'><Loader2 className='animate-spin' /></div>
      ) : rows.length === 0 ? (
        <p className='text-sm text-muted-foreground'>{query ? 'Nenhum utilizador corresponde à pesquisa.' : 'Não existem utilizadores para apresentar.'}</p>
      ) : (
        <div className='space-y-3'>
          {rows.map((u) => {
            const status: AccountStatus = isAccountStatus(u.account_status) ? u.account_status : 'active';
            const mine = u.id === currentUserId;
            const targets = mine ? [] : statusTargets(status, u.role);
            const busy = busyId === u.id;
            return (
              <article key={u.id} className='rounded-xl border p-3 text-sm'>
                <div className='flex flex-wrap items-start justify-between gap-3'>
                  <div className='min-w-0'>
                    <p className='truncate font-medium'>{u.full_name || 'Sem nome definido'}{mine ? ' (você)' : ''}</p>
                    <p className='truncate text-muted-foreground'>{u.email || u.id}</p>
                    {u.phone ? (
                      <a href={whatsappLink(u.phone)} target='_blank' rel='noopener noreferrer' className='mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-emerald-700 underline'>
                        <MessageCircle className='size-3.5' />{formatMzPhone(u.phone)}
                      </a>
                    ) : (
                      <p className='text-xs text-muted-foreground'>Sem WhatsApp registado</p>
                    )}
                    <p className='text-xs text-muted-foreground'>Registado em {u.created_at ? new Date(u.created_at).toLocaleDateString('pt-MZ') : '—'}</p>
                  </div>
                  <span className={'rounded-full px-3 py-1 text-xs font-semibold ' + STATUS_BADGE[status]}>{ACCOUNT_STATUS_LABEL[status]}</span>
                </div>

                <div className='mt-3 flex flex-wrap items-center gap-2'>
                  <select
                    aria-label={'Cargo de ' + (u.email ?? u.id)}
                    value={u.role}
                    disabled={busy || mine}
                    onChange={(e) => void changeRole(u, e.target.value as Role)}
                    className='h-9 rounded-lg border bg-background px-3 text-sm'
                  >
                    {(Object.keys(ROLE_LABEL) as Role[]).map((role) => <option key={role} value={role}>{ROLE_LABEL[role]}</option>)}
                  </select>
                  {targets.map((target) => (
                    <Button
                      key={target}
                      size='sm'
                      variant={target === 'active' ? 'default' : 'outline'}
                      disabled={busy}
                      onClick={() => void changeStatus(u, target)}
                    >
                      {busy ? <Loader2 className='animate-spin' /> : null}
                      {ACTION_LABEL[target]}
                    </Button>
                  ))}
                </div>
              </article>
            );
          })}
          {total > rows.length && (
            <p className='text-xs text-muted-foreground'>A mostrar os {rows.length} mais recentes de {total}. Use a pesquisa para encontrar os outros.</p>
          )}
        </div>
      )}
    </section>
  );
}
