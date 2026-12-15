import { describe, expect, it } from 'vitest';
import { ADMIN_TABS, ADMIN_TAB_IDS, nextAdminTab, resolveAdminTab } from './admin-tabs';

describe('abas da administração geral', () => {
  it('tem as 5 abas pedidas, pela ordem certa', () => {
    expect(ADMIN_TABS.map((tab) => tab.label)).toEqual(['Visão geral', 'Hotéis', 'Fotos em destaque', 'Gestores e convites', 'Utilizadores']);
    expect(ADMIN_TABS.map((tab) => tab.id)).toEqual([...ADMIN_TAB_IDS]);
  });

  it('abre a aba pedida no endereço', () => {
    expect(resolveAdminTab('utilizadores')).toBe('utilizadores');
    expect(resolveAdminTab('fotos')).toBe('fotos');
  });

  it('sem aba, ou com aba inválida, abre a Visão geral', () => {
    expect(resolveAdminTab(undefined)).toBe('visao-geral');
    expect(resolveAdminTab('')).toBe('visao-geral');
    expect(resolveAdminTab('admin')).toBe('visao-geral');
    expect(resolveAdminTab(42)).toBe('visao-geral');
    expect(resolveAdminTab(['hoteis'])).toBe('visao-geral');
  });

  it('as setas percorrem as abas e dão a volta', () => {
    expect(nextAdminTab('visao-geral', 'ArrowRight')).toBe('hoteis');
    expect(nextAdminTab('utilizadores', 'ArrowRight')).toBe('visao-geral');
    expect(nextAdminTab('visao-geral', 'ArrowLeft')).toBe('utilizadores');
    expect(nextAdminTab('hoteis', 'ArrowLeft')).toBe('visao-geral');
  });

  it('Home e End vão à primeira e à última aba; outras teclas não fazem nada', () => {
    expect(nextAdminTab('fotos', 'Home')).toBe('visao-geral');
    expect(nextAdminTab('fotos', 'End')).toBe('utilizadores');
    expect(nextAdminTab('fotos', 'Enter')).toBeNull();
    expect(nextAdminTab('fotos', 'a')).toBeNull();
  });
});
