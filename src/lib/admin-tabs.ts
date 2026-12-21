// Abas da administração geral. A aba activa vive no endereço (?aba=...), para o botão "voltar"
// e as ligações directas funcionarem.

export const ADMIN_TAB_IDS = ['visao-geral', 'hoteis', 'reservas', 'fotos', 'gestores', 'utilizadores'] as const;
export type AdminTab = (typeof ADMIN_TAB_IDS)[number];

export const ADMIN_TABS: { id: AdminTab; label: string }[] = [
  { id: 'visao-geral', label: 'Visão geral' },
  { id: 'hoteis', label: 'Hotéis' },
  { id: 'reservas', label: 'Reservas' },
  { id: 'fotos', label: 'Fotos em destaque' },
  { id: 'gestores', label: 'Gestores e convites' },
  { id: 'utilizadores', label: 'Utilizadores' },
];

/** Qualquer valor em falta ou inválido abre a Visão geral. */
export function resolveAdminTab(value: unknown): AdminTab {
  return typeof value === 'string' && (ADMIN_TAB_IDS as readonly string[]).includes(value) ? (value as AdminTab) : 'visao-geral';
}

/** Aba para onde uma tecla de navegação (setas, Home, End) leva; null para as restantes teclas. */
export function nextAdminTab(current: AdminTab, key: string): AdminTab | null {
  const index = ADMIN_TAB_IDS.indexOf(current);
  const last = ADMIN_TAB_IDS.length - 1;
  if (key === 'ArrowRight') return ADMIN_TAB_IDS[index === last ? 0 : index + 1]!;
  if (key === 'ArrowLeft') return ADMIN_TAB_IDS[index === 0 ? last : index - 1]!;
  if (key === 'Home') return ADMIN_TAB_IDS[0];
  if (key === 'End') return ADMIN_TAB_IDS[last]!;
  return null;
}

export const adminTabId = (id: AdminTab) => 'admin-tab-' + id;
export const adminPanelId = (id: AdminTab) => 'admin-panel-' + id;
