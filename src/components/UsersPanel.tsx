import { useCallback, useEffect, useRef, useState } from 'react';
import { Building2, ChevronLeft, ChevronRight, Loader2, MessageCircle, Search, Users } from 'lucide-react';
import { toast } from 'sonner';
import { avatarUrl } from '@/lib/avatar-url';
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
type RoleFilter = 'all' | Role;
type StatusFilter = 'all' | AccountStatus;

type UserRow = {
  id: string;
  email: string | null;
  full_name: string | null;
  phone: string | null;
  avatar_path: string | null;
  role: string;
  account_status: string;
  created_at: string | null;
};

const ROLE_LABEL: Record<Role, string> = {
  cliente: 'Cliente',
  hotel_admin: 'Gestor de hotel',
  super_admin: 'Administrador geral',
};
const STATUS_BADGE: Record<AccountStatus, string> = {
  active: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  suspended: 'border-amber-200 bg-amber-50 text-amber-900',
  blocked: 'border-rose-200 bg-rose-50 text-rose-800',
};
const ACTION_LABEL: Record<AccountStatus, string> = {
  active: 'Reactivar',
  suspended: 'Suspender',
  blocked: 'Bloquear',
};
const PAGE_SIZE = 25;
const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'active', label: 'Activos' },
  { value: 'suspended', label: 'Suspensos' },
  { value: 'blocked', label: 'Bloqueados' },
];

function initials(name: string | null, email: string | null) {
  const source = (name || email || 'Utilizador').trim();
  return source.split(/[\s.@_-]+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('');
}

/** Pesquisa com filtros por cargo/estado e paginação no servidor. */
export function UsersPanel({
  currentUserId,
  onChanged,
  onAssignHotel,
  id,
}: {
  currentUserId: string;
  onChanged?: () => Promise<void> | void;
  /** Se existir, cada conta ativa ganha o botão "Dar hotel". */
  onAssignHotel?: (user: { id: string; email: string | null; full_name: string | null; role: string; account_status: string }) => void;
  id?: string;
}) {
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<UserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const request = useRef(0);

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(sanitizeSearch(text)), 300);
    return () => window.clearTimeout(timer);
  }, [text]);

  const load = useCallback(async () => {
    const id = ++request.current;
    setLoading(true);
    let q = supabase
      .from('profiles')
      .select('id, email, full_name, phone, avatar_path, role, account_status, created_at', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);

    if (query) q = q.or('full_name.ilike.%' + query + '%,email.ilike.%' + query + '%,phone.ilike.%' + query + '%');
    if (roleFilter !== 'all') q = q.eq('role', roleFilter);
    if (statusFilter !== 'all') q = q.eq('account_status', statusFilter);

    const { data, error, count } = await q;
    if (id !== request.current) return;
    if (error) toast.error('Não foi possível carregar os utilizadores: ' + error.message);
    else {
      setRows(data ?? []);
      setTotal(count ?? data?.length ?? 0);
    }
    setLoading(false);
  }, [page, query, roleFilter, statusFilter]);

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
    } finally {
      setBusyId(null);
    }
  }

  async function changeStatus(user: UserRow, status: AccountStatus) {
    const name = user.full_name || user.email || 'esta conta';
    const question: Record<AccountStatus, string> = {
      active: 'Reactivar ' + name + '?',
      suspended: 'Suspender ' + name + '? A pessoa deixa de entrar e de reservar até ser reactivada.',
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
    } finally {
      setBusyId(null);
    }
  }

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const firstResult = total === 0 ? 0 : page * PAGE_SIZE + 1;
  const lastResult = Math.min(total, (page + 1) * PAGE_SIZE);

  return (
    <section id={id} className='scroll-mt-24 overflow-hidden rounded-3xl border bg-card shadow-soft'>
      <div className='border-b bg-gradient-to-r from-secondary/70 to-card p-5 sm:p-7'>
        <div className='flex flex-wrap items-start justify-between gap-3'>
          <div className='flex items-center gap-3'>
            <span className='grid size-11 place-items-center rounded-2xl bg-primary/10 text-primary'>
              <Users className='size-5' />
            </span>
            <div>
              <h2 className='text-xl font-extrabold tracking-tight'>Utilizadores</h2>
              <p className='mt-0.5 text-xs text-muted-foreground'>Pesquise, filtre e administre as contas da plataforma.</p>
            </div>
          </div>
          <span className='rounded-full border bg-card px-3 py-1.5 text-xs font-bold text-muted-foreground'>
            {loading ? 'A actualizar…' : total.toLocaleString('pt-MZ') + ' resultado(s)'}
          </span>
        </div>

        <div className='mt-5 grid gap-3 lg:grid-cols-[minmax(0,1fr)_220px]'>
          <label className='relative block'>
            <span className='sr-only'>Pesquisar utilizadores</span>
            <Search className='pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
            <input
              type='search'
              value={text}
              onChange={(e) => { setText(e.target.value); setPage(0); }}
              placeholder='Pesquisar por nome, e-mail ou WhatsApp'
              className='h-12 w-full rounded-2xl border bg-card pl-10 pr-4 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15'
              autoComplete='off'
            />
          </label>
          <label className='block'>
            <span className='sr-only'>Filtrar por cargo</span>
            <select
              value={roleFilter}
              onChange={(e) => { setRoleFilter(e.target.value as RoleFilter); setPage(0); }}
              className='h-12 w-full rounded-2xl border bg-card px-3 text-sm font-medium outline-none focus:border-primary focus:ring-2 focus:ring-primary/15'
            >
              <option value='all'>Todos os cargos</option>
              {(Object.keys(ROLE_LABEL) as Role[]).map((role) => (
                <option key={role} value={role}>{ROLE_LABEL[role]}</option>
              ))}
            </select>
          </label>
        </div>

        <div className='mt-3 flex flex-wrap gap-2' aria-label='Filtrar por estado da conta'>
          {STATUS_FILTERS.map((filter) => (
            <button
              key={filter.value}
              type='button'
              aria-pressed={statusFilter === filter.value}
              onClick={() => { setStatusFilter(filter.value); setPage(0); }}
              className={
                'h-9 rounded-full border px-3.5 text-xs font-bold transition ' +
                (statusFilter === filter.value
                  ? 'border-primary bg-primary text-primary-foreground shadow-soft'
                  : 'bg-card text-muted-foreground hover:bg-muted hover:text-foreground')
              }
            >
              {filter.label}
            </button>
          ))}
        </div>
      </div>

      <div className='p-4 sm:p-6'>
        {loading && rows.length === 0 ? (
          <div role='status' className='grid place-items-center gap-2 py-12 text-sm text-muted-foreground'>
            <Loader2 className='size-5 animate-spin' />
            A carregar utilizadores…
          </div>
        ) : rows.length === 0 ? (
          <div className='rounded-2xl border border-dashed bg-muted/20 px-4 py-12 text-center'>
            <Users className='mx-auto size-8 text-muted-foreground' />
            <p className='mt-3 text-sm font-semibold'>Nenhum utilizador encontrado</p>
            <p className='mt-1 text-xs text-muted-foreground'>Altere os termos de pesquisa ou os filtros seleccionados.</p>
            <Button
              type='button'
              variant='outline'
              size='sm'
              className='mt-4 rounded-full'
              onClick={() => { setText(''); setQuery(''); setRoleFilter('all'); setStatusFilter('all'); setPage(0); }}
            >
              Limpar filtros
            </Button>
          </div>
        ) : (
          <div className='space-y-3'>
            {rows.map((u) => {
              const status: AccountStatus = isAccountStatus(u.account_status) ? u.account_status : 'active';
              const mine = u.id === currentUserId;
              const targets = mine ? [] : statusTargets(status, u.role);
              const busy = busyId === u.id;
              const role = (u.role in ROLE_LABEL ? u.role : 'cliente') as Role;

              return (
                <article key={u.id} className='rounded-2xl border bg-card p-4 transition hover:border-primary/30 hover:shadow-soft sm:p-5'>
                  <div className='flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between'>
                    <div className='flex min-w-0 items-start gap-3'>
                      {avatarUrl(u.avatar_path) ? (
                        <img src={avatarUrl(u.avatar_path) ?? ''} alt='' loading='lazy' className='size-11 shrink-0 rounded-2xl border object-cover' />
                      ) : (
                        <span className='grid size-11 shrink-0 place-items-center rounded-2xl bg-secondary text-sm font-extrabold text-primary'>
                          {initials(u.full_name, u.email)}
                        </span>
                      )}
                      <div className='min-w-0'>
                        <p className='truncate text-sm font-bold text-foreground'>
                          {u.full_name || 'Sem nome definido'}{mine ? ' (você)' : ''}
                        </p>
                        <p className='mt-0.5 truncate text-xs text-muted-foreground'>{u.email || u.id}</p>
                        {u.phone ? (
                          <a href={whatsappLink(u.phone)} target='_blank' rel='noopener noreferrer' className='mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:underline'>
                            <MessageCircle className='size-3.5' />{formatMzPhone(u.phone)}
                          </a>
                        ) : (
                          <p className='mt-1 text-xs text-muted-foreground'>Sem WhatsApp registado</p>
                        )}
                        <p className='mt-1 text-[11px] text-muted-foreground'>
                          Registado em {u.created_at ? new Date(u.created_at).toLocaleDateString('pt-MZ') : '—'}
                        </p>
                      </div>
                    </div>

                    <div className='flex flex-wrap items-center gap-2 sm:justify-end'>
                      <span className={'rounded-full border px-3 py-1 text-[11px] font-bold ' + STATUS_BADGE[status]}>
                        {ACCOUNT_STATUS_LABEL[status]}
                      </span>
                      <span className='rounded-full border bg-muted/50 px-3 py-1 text-[11px] font-semibold text-muted-foreground'>
                        {ROLE_LABEL[role]}
                      </span>
                    </div>
                  </div>

                  <div className='mt-4 flex flex-wrap items-center gap-2 border-t pt-3'>
                    <label className='sr-only' htmlFor={'role-' + u.id}>Cargo do utilizador</label>
                    <select
                      id={'role-' + u.id}
                      aria-label={'Cargo de ' + (u.email ?? u.id)}
                      value={role}
                      disabled={busy || mine}
                      onChange={(e) => void changeRole(u, e.target.value as Role)}
                      className='h-9 min-w-44 rounded-xl border bg-background px-3 text-xs font-semibold disabled:opacity-50'
                    >
                      {(Object.keys(ROLE_LABEL) as Role[]).map((option) => (
                        <option key={option} value={option}>{ROLE_LABEL[option]}</option>
                      ))}
                    </select>
                    {onAssignHotel && status === 'active' ? (
                      <Button
                        size='sm'
                        variant='outline'
                        className='h-9 rounded-full text-xs'
                        disabled={busy}
                        onClick={() => onAssignHotel({ id: u.id, email: u.email, full_name: u.full_name, role: u.role, account_status: u.account_status })}
                      >
                        <Building2 className='mr-1 size-3.5' />Dar hotel
                      </Button>
                    ) : null}
                    {targets.map((target) => (
                      <Button
                        key={target}
                        size='sm'
                        variant={target === 'active' ? 'default' : 'outline'}
                        className='h-9 rounded-full text-xs'
                        disabled={busy}
                        onClick={() => void changeStatus(u, target)}
                      >
                        {busy ? <Loader2 className='mr-1 size-3.5 animate-spin' /> : null}
                        {ACTION_LABEL[target]}
                      </Button>
                    ))}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {total > 0 ? (
          <div className='mt-5 flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between'>
            <p className='text-xs text-muted-foreground'>
              A mostrar <strong className='text-foreground'>{firstResult}–{lastResult}</strong> de{' '}
              <strong className='text-foreground'>{total}</strong> utilizadores
            </p>
            <div className='flex items-center gap-2'>
              <Button
                type='button'
                size='sm'
                variant='outline'
                className='rounded-full'
                disabled={page === 0 || loading}
                onClick={() => setPage((value) => Math.max(0, value - 1))}
              >
                <ChevronLeft className='mr-1 size-4' />Anterior
              </Button>
              <span className='min-w-20 text-center text-xs font-semibold text-muted-foreground'>
                Página {page + 1} / {pageCount}
              </span>
              <Button
                type='button'
                size='sm'
                variant='outline'
                className='rounded-full'
                disabled={page + 1 >= pageCount || loading}
                onClick={() => setPage((value) => Math.min(pageCount - 1, value + 1))}
              >
                Seguinte<ChevronRight className='ml-1 size-4' />
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
