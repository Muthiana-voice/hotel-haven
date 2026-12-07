import { describe, expect, it } from 'vitest';
import { friendlyAuthError, isAccountStatus, sanitizeSearch, statusTargets } from './account-status';

describe('statusTargets', () => {
  it('conta ativa: suspender ou bloquear', () => {
    expect(statusTargets('active', 'cliente')).toEqual(['suspended', 'blocked']);
  });
  it('suspensa: reativar ou bloquear; bloqueada: só reativar', () => {
    expect(statusTargets('suspended', 'hotel_admin')).toEqual(['active', 'blocked']);
    expect(statusTargets('blocked', 'cliente')).toEqual(['active']);
  });
  it('administradores gerais não se suspendem nem bloqueiam', () => {
    expect(statusTargets('active', 'super_admin')).toEqual([]);
  });
});

describe('sanitizeSearch / isAccountStatus / friendlyAuthError', () => {
  it('limpa caracteres que quebram o filtro', () => {
    expect(sanitizeSearch('  ana,silva) %_ ')).toBe('ana silva');
    expect(sanitizeSearch('a'.repeat(100))).toHaveLength(60);
  });
  it('reconhece estados', () => {
    expect(isAccountStatus('blocked')).toBe(true);
    expect(isAccountStatus('xpto')).toBe(false);
  });
  it('traduz o erro de conta bloqueada', () => {
    expect(friendlyAuthError('User is banned')).toMatch(/suspensa ou bloqueada/);
    expect(friendlyAuthError('Invalid login credentials')).toBe('Invalid login credentials');
  });
});
