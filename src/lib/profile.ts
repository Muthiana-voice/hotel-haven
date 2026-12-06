import type { Role } from '@/lib/auth';

export type ProfileFacts = {
  role: Role | null;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  /** Fornecedores de login da conta (ex.: ['email'], ['google']). */
  providers: readonly string[];
  /** Marca guardada quando a pessoa criou a sua palavra-passe no site. */
  hasPasswordFlag: boolean;
};

/** Quem entrou só com Google ainda não tem palavra-passe: tem de criar uma. */
export function needsPassword(facts: Pick<ProfileFacts, 'providers' | 'hasPasswordFlag'>): boolean {
  const usesGoogle = facts.providers.includes('google');
  const hasEmailLogin = facts.providers.includes('email');
  return usesGoogle && !hasEmailLogin && !facts.hasPasswordFlag;
}

/** Hóspedes precisam de nome, apelido e WhatsApp (e palavra-passe, se vieram do Google). Gestores e administradores não são obrigados. */
export function needsProfileCompletion(facts: ProfileFacts): boolean {
  if (facts.role !== 'cliente') return false;
  const missingContact = !facts.firstName?.trim() || !facts.lastName?.trim() || !facts.phone;
  return missingContact || needsPassword(facts);
}

/** Só aceita caminhos internos (começam por "/" e não por "//"), para evitar redirecionamentos para sites externos. */
export function safeNext(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return undefined;
  return value;
}
