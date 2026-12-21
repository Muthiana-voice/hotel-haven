import { useEffect, useMemo, useState } from 'react';
import { Building2, Loader2, Search, UserRound, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { sanitizeSearch } from '@/lib/account-status';

export type AssignHotel = { id: string; name: string; city: string; province: string | null; owner_id: string | null };
export type AssignUser = { id: string; email: string | null; full_name: string | null; role: string; account_status: string };

const ROLE_LABEL: Record<string, string> = {
  cliente: 'Cliente',
  hotel_admin: 'Gestor de hotel',
  super_admin: 'Administrador geral',
};

const who = (u: { full_name: string | null; email: string | null }) => u.full_name || u.email || 'Sem nome';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hotels: AssignHotel[];
  /** Hotel já escolhido (quando se abre a partir de um hotel). */
  initialHotelId?: string | undefined;
  /** Utilizador já escolhido (quando se abre a partir de um utilizador). */
  initialUser?: AssignUser | null | undefined;
  onDone: () => Promise<void> | void;
};

/**
 * Dá um hotel a um utilizador. Se a conta for de cliente, passa também a Gestor de hotel.
 * Um gestor pode ter vários hotéis: basta repetir a atribuição com outro hotel.
 * Só o administrador geral consegue fazer isto (as regras da base de dados garantem-no).
 */
export function AssignHotelDialog({ open, onOpenChange, hotels, initialHotelId, initialUser, onDone }: Props) {
  const [hotelId, setHotelId] = useState('');
  const [user, setUser] = useState<AssignUser | null>(null);
  const [text, setText] = useState('');
  const [results, setResults] = useState<AssignUser[]>([]);
  const [searching, setSearching] = useState(false);
  const [owned, setOwned] = useState<number | null>(null);
  const [currentOwner, setCurrentOwner] = useState<AssignUser | null>(null);
  const [busy, setBusy] = useState(false);

  // Ao abrir, recomeça com o que veio pré-escolhido.
  useEffect(() => {
    if (!open) return;
    setHotelId(initialHotelId ?? '');
    setUser(initialUser ?? null);
    setText('');
    setResults([]);
  }, [open, initialHotelId, initialUser]);

  // Pesquisa de utilizadores por nome ou e-mail.
  useEffect(() => {
    if (!open || user) return;
    const term = sanitizeSearch(text);
    if (term.length < 2) { setResults([]); return; }
    let active = true;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      const { data, error } = await supabase
        .from('profiles')
        .select('id, email, full_name, role, account_status')
        .or('full_name.ilike.%' + term + '%,email.ilike.%' + term + '%')
        .order('full_name')
        .limit(8);
      if (!active) return;
      setSearching(false);
      if (error) toast.error('Não foi possível pesquisar: ' + error.message);
      else setResults(data ?? []);
    }, 300);
    return () => { active = false; window.clearTimeout(timer); };
  }, [text, open, user]);

  // Quantos hotéis a pessoa já gere.
  useEffect(() => {
    if (!open || !user) { setOwned(null); return; }
    let active = true;
    void supabase.from('hotels').select('id', { count: 'exact', head: true }).eq('owner_id', user.id).then(({ count }) => {
      if (active) setOwned(count ?? 0);
    });
    return () => { active = false; };
  }, [open, user]);

  const hotel = useMemo(() => hotels.find((h) => h.id === hotelId) ?? null, [hotels, hotelId]);

  // Quem gere o hotel escolhido neste momento.
  useEffect(() => {
    setCurrentOwner(null);
    if (!open || !hotel?.owner_id) return;
    let active = true;
    void supabase.from('profiles').select('id, email, full_name, role, account_status').eq('id', hotel.owner_id).maybeSingle().then(({ data }) => {
      if (active) setCurrentOwner(data ?? null);
    });
    return () => { active = false; };
  }, [open, hotel?.owner_id]);

  const inactive = !!user && user.account_status !== 'active';
  const alreadyOwner = !!hotel && !!user && hotel.owner_id === user.id;
  const canSubmit = !!hotel && !!user && !inactive && !alreadyOwner && !busy;

  let summary = '';
  if (hotel && user) {
    if (alreadyOwner) summary = who(user) + ' já gere ' + hotel.name + '.';
    else if (user.role === 'cliente') summary = who(user) + ' passa a Gestor de hotel e fica responsável por ' + hotel.name + '.';
    else if (user.role === 'super_admin') summary = who(user) + ' é administrador geral e passa a constar como responsável por ' + hotel.name + '.';
    else summary = who(user) + ' passa a gerir também ' + hotel.name + (owned !== null ? ' (total: ' + (owned + 1) + ' hotel(is)).' : '.');
  }

  async function assign() {
    if (!hotel || !user || !canSubmit) return;
    if (hotel.owner_id && !window.confirm('Este hotel já tem gestor' + (currentOwner ? ' (' + who(currentOwner) + ')' : '') + '. Passar a gestão para ' + who(user) + '?')) return;
    setBusy(true);
    try {
      // 1) Promove a conta, se ainda for de cliente.
      if (user.role === 'cliente') {
        const { data, error } = await supabase.from('profiles').update({ role: 'hotel_admin' }).eq('id', user.id).select('id');
        if (error) throw new Error(error.message);
        if (!data || data.length === 0) throw new Error('Não foi possível promover a conta a Gestor de hotel.');
      }
      // 2) Dá o hotel à conta.
      const { data, error } = await supabase.from('hotels').update({ owner_id: user.id }).eq('id', hotel.id).select('id');
      if (error) throw new Error(error.message);
      if (!data || data.length === 0) throw new Error('Não foi possível atribuir o hotel.');
      toast.success(hotel.name + ' atribuído a ' + who(user) + '.');
      await onDone();
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível atribuir o hotel.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='max-h-[92vh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-3xl p-5 sm:p-6'>
        <DialogHeader className='text-left'>
          <DialogTitle className='font-display text-2xl font-extrabold'>Atribuir hotel a um utilizador</DialogTitle>
          <DialogDescription className='text-sm'>
            A conta passa a gerir o hotel. Se ainda for de cliente, é promovida a Gestor de hotel. Pode dar vários hotéis à mesma pessoa.
          </DialogDescription>
        </DialogHeader>

        <div className='space-y-5'>
          <label className='block text-sm font-bold'>
            Hotel
            <select
              value={hotelId}
              onChange={(e) => setHotelId(e.target.value)}
              className='mt-1.5 h-11 w-full rounded-2xl border bg-background px-3 text-sm font-medium'
            >
              <option value=''>Escolha um hotel…</option>
              {hotels.map((h) => (
                <option key={h.id} value={h.id}>{h.name} · {[h.city, h.province].filter(Boolean).join(', ')}{h.owner_id ? ' (já tem gestor)' : ''}</option>
              ))}
            </select>
          </label>

          {hotel?.owner_id && (
            <p className='rounded-2xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900'>
              Gestor atual: <strong>{currentOwner ? who(currentOwner) : 'a carregar…'}</strong>. Se continuar, a gestão passa para a nova conta.
            </p>
          )}

          <div>
            <p className='text-sm font-bold'>Utilizador</p>
            {user ? (
              <div className='mt-1.5 flex items-center justify-between gap-3 rounded-2xl border bg-muted/30 p-3'>
                <div className='flex min-w-0 items-center gap-3'>
                  <span className='grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-primary'><UserRound className='size-5' /></span>
                  <div className='min-w-0'>
                    <p className='truncate text-sm font-bold'>{who(user)}</p>
                    <p className='truncate text-xs text-muted-foreground'>{user.email} · {ROLE_LABEL[user.role] ?? user.role}</p>
                  </div>
                </div>
                {!initialUser && (
                  <Button type='button' size='icon' variant='ghost' aria-label='Escolher outra conta' onClick={() => { setUser(null); setText(''); }}>
                    <X className='size-4' />
                  </Button>
                )}
              </div>
            ) : (
              <div className='mt-1.5'>
                <label className='relative block'>
                  <span className='sr-only'>Pesquisar utilizador</span>
                  <Search className='pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
                  <input
                    type='search'
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder='Nome ou e-mail (mínimo 2 letras)'
                    className='h-11 w-full rounded-2xl border bg-background pl-10 pr-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15'
                    autoComplete='off'
                  />
                </label>
                {searching && <p className='mt-2 text-xs text-muted-foreground'>A pesquisar…</p>}
                {!searching && text.trim().length >= 2 && results.length === 0 && (
                  <p className='mt-2 text-xs text-muted-foreground'>Nenhuma conta encontrada. A pessoa precisa de ter criado conta; ou use "Convidar gestor" para quem ainda não tem.</p>
                )}
                {results.length > 0 && (
                  <ul className='mt-2 max-h-56 space-y-1.5 overflow-y-auto'>
                    {results.map((r) => (
                      <li key={r.id}>
                        <button
                          type='button'
                          onClick={() => setUser(r)}
                          className='flex w-full items-center justify-between gap-3 rounded-2xl border bg-card px-3.5 py-2.5 text-left transition hover:border-primary/40 hover:bg-muted/40'
                        >
                          <span className='min-w-0'>
                            <span className='block truncate text-sm font-semibold'>{who(r)}</span>
                            <span className='block truncate text-xs text-muted-foreground'>{r.email}</span>
                          </span>
                          <span className='shrink-0 rounded-full border bg-muted/50 px-2.5 py-1 text-[11px] font-semibold text-muted-foreground'>{ROLE_LABEL[r.role] ?? r.role}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          {inactive && (
            <p role='alert' className='rounded-2xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800'>
              Esta conta está suspensa ou bloqueada. Reactive-a primeiro no separador Utilizadores.
            </p>
          )}

          {summary && !inactive && (
            <p className='flex items-start gap-2 rounded-2xl bg-secondary px-3.5 py-3 text-sm'>
              <Building2 className='mt-0.5 size-4 shrink-0 text-primary' />
              <span>{summary}</span>
            </p>
          )}
        </div>

        <div className='mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end'>
          <Button type='button' variant='outline' className='h-11 rounded-full' onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button type='button' className='h-11 rounded-full font-bold' disabled={!canSubmit} onClick={() => void assign()}>
            {busy ? <><Loader2 className='mr-1.5 size-4 animate-spin' />A atribuir…</> : 'Atribuir hotel'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
