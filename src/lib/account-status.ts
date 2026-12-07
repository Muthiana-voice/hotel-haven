// Estado das contas (gerido pelo administrador geral). A regra real está na base de dados:
// função set_account_status e gatilhos; aqui só se decide o que mostrar.

export type AccountStatus = 'active' | 'suspended' | 'blocked';

export const ACCOUNT_STATUS_LABEL: Record<AccountStatus, string> = {
  active: 'Ativa',
  suspended: 'Suspensa',
  blocked: 'Bloqueada',
};

export function isAccountStatus(value: unknown): value is AccountStatus {
  return value === 'active' || value === 'suspended' || value === 'blocked';
}

/** Para onde se pode mudar a conta a partir do estado actual. Administradores gerais não se suspendem. */
export function statusTargets(current: AccountStatus, role: string): AccountStatus[] {
  if (role === 'super_admin') return [];
  if (current === 'active') return ['suspended', 'blocked'];
  if (current === 'suspended') return ['active', 'blocked'];
  return ['active'];
}

/** Tira caracteres que quebram o filtro .or() do PostgREST e os curingas do ilike. */
export function sanitizeSearch(input: string): string {
  return input.replace(/[,()%_*\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
}

export const ACCOUNT_BLOCKED_MESSAGE = 'A sua conta está suspensa ou bloqueada. Contacte o suporte.';

/** O Supabase devolve "User is banned" quando uma conta bloqueada tenta entrar. */
export function friendlyAuthError(message: string): string {
  return /banned/i.test(message) ? ACCOUNT_BLOCKED_MESSAGE : message;
}
