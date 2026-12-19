import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import type { Role } from '@/lib/auth';
import { toast } from 'sonner';
import { ACCOUNT_BLOCKED_MESSAGE, isAccountStatus, type AccountStatus } from '@/lib/account-status';
import { needsPassword, needsProfileCompletion } from '@/lib/profile';

export type Account = {
  id: string;
  name: string;
  email: string | null;
  initials: string;
  role: Role | null;
  firstName: string | null;
  lastName: string | null;
  /** WhatsApp em formato internacional (+258...). */
  phone: string | null;
  /** Indica se o número guardado foi confirmado por código. */
  phoneVerified: boolean;
  /** Hóspede sem nome, apelido, WhatsApp (ou sem palavra-passe, se veio do Google). */
  needsProfile: boolean;
  /** Conta criada com Google que ainda não tem palavra-passe. */
  needsPassword: boolean;
  /** Estado da conta: só contas ativas podem usar o site. */
  status: AccountStatus;
};

export const ROLE_LABEL: Record<Role, string> = {
  cliente: 'Hóspede',
  hotel_admin: 'Gestor de hotel',
  super_admin: 'Administrador geral',
};

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'L';
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return (first + last).toUpperCase();
}

function providersOf(user: User): string[] {
  const raw: unknown = user.app_metadata?.providers;
  if (Array.isArray(raw)) return raw.filter((item): item is string => typeof item === 'string');
  const single: unknown = user.app_metadata?.provider;
  return typeof single === 'string' ? [single] : [];
}

/** Lê o perfil do utilizador e calcula o que ainda falta preencher. */
export async function loadAccount(user: User): Promise<Account> {
  // phone_verified_at ainda não existe nos tipos gerados; consulta dinâmica sem editar tipos à mão.
  const profileResult = await supabase
    .from('profiles')
    .select('role, full_name, first_name, last_name, phone, account_status, phone_verified_at' as string)
    .eq('id', user.id)
    .maybeSingle();
  const { data } = profileResult as unknown as { data: { role: string | null; full_name: string | null; first_name: string | null; last_name: string | null; phone: string | null; account_status: string | null; phone_verified_at: string | null } | null };

  const meta = user.user_metadata as { full_name?: string; name?: string; has_password?: boolean } | undefined;
  const firstName = data?.first_name ?? null;
  const lastName = data?.last_name ?? null;
  const fromParts = [firstName, lastName].filter(Boolean).join(' ').trim();
  const name = fromParts || data?.full_name || meta?.full_name || meta?.name || user.email?.split('@')[0] || 'Conta';
  const role = (data?.role as Role | undefined) ?? null;
  const phone = data?.phone ?? null;
  const facts = { providers: providersOf(user), hasPasswordFlag: meta?.has_password === true };

  return {
    id: user.id,
    name,
    email: user.email ?? null,
    initials: initialsOf(name),
    role,
    firstName,
    lastName,
    phone,
    phoneVerified: Boolean(data?.phone_verified_at),
    needsProfile: needsProfileCompletion({ role, firstName, lastName, phone, ...facts }),
    needsPassword: needsPassword(facts),
    status: isAccountStatus(data?.account_status) ? data.account_status : 'active',
  };
}

type AccountState = { loading: boolean; account: Account | null };
type AccountContextValue = AccountState & { refresh: () => Promise<void> };

const AccountContext = createContext<AccountContextValue | null>(null);

/**
 * Uma única subscrição de autenticação e uma única leitura do perfil para toda a app.
 * Fica no __root.tsx; os componentes continuam a usar useAccount() como antes.
 */
export function AccountProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AccountState>({ loading: true, account: null });
  const active = useRef(true);

  const apply = useCallback(async (user: User | null | undefined) => {
    if (!user) {
      if (active.current) setState({ loading: false, account: null });
      return;
    }
    const account = await loadAccount(user);
    if (account.status !== 'active') {
      // Conta suspensa ou bloqueada pelo administrador: termina a sessão neste navegador.
      await supabase.auth.signOut();
      if (active.current) {
        setState({ loading: false, account: null });
        toast.error(ACCOUNT_BLOCKED_MESSAGE);
      }
      return;
    }
    if (active.current) setState({ loading: false, account });
  }, []);

  useEffect(() => {
    active.current = true;
    void supabase.auth.getSession().then(({ data }) => apply(data.session?.user));
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      // Sem chamadas ao Supabase dentro do callback: adia-se para evitar bloqueios.
      setTimeout(() => void apply(session?.user), 0);
    });
    return () => {
      active.current = false;
      subscription.unsubscribe();
    };
  }, [apply]);

  /** Volta a ler o perfil (por exemplo, depois de guardar o WhatsApp). */
  const refresh = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    await apply(data.session?.user);
  }, [apply]);

  const value = useMemo(() => ({ ...state, refresh }), [state, refresh]);
  return createElement(AccountContext.Provider, { value }, children);
}

/** Estado da conta actual: nome, contacto, cargo e o que falta preencher. */
export function useAccount(): AccountContextValue {
  const context = useContext(AccountContext);
  if (!context) throw new Error('useAccount precisa de estar dentro de <AccountProvider> (ver __root.tsx).');
  return context;
}
