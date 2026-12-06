import { describe, expect, it } from 'vitest';
import { needsPassword, needsProfileCompletion, safeNext, type ProfileFacts } from './profile';

const complete: ProfileFacts = {
  role: 'cliente',
  firstName: 'Ana',
  lastName: 'Silva',
  phone: '+258841234567',
  providers: ['email'],
  hasPasswordFlag: false,
};

describe('needsProfileCompletion', () => {
  it('não pede nada a um perfil completo', () => {
    expect(needsProfileCompletion(complete)).toBe(false);
  });
  it('pede o contacto quando falta nome, apelido ou WhatsApp', () => {
    expect(needsProfileCompletion({ ...complete, phone: null })).toBe(true);
    expect(needsProfileCompletion({ ...complete, firstName: ' ' })).toBe(true);
    expect(needsProfileCompletion({ ...complete, lastName: null })).toBe(true);
  });
  it('quem entrou só com Google tem de criar palavra-passe', () => {
    const google = { ...complete, providers: ['google'] };
    expect(needsPassword(google)).toBe(true);
    expect(needsProfileCompletion(google)).toBe(true);
    expect(needsProfileCompletion({ ...google, hasPasswordFlag: true })).toBe(false);
  });
  it('conta com e-mail e Google já tem palavra-passe', () => {
    expect(needsPassword({ providers: ['google', 'email'], hasPasswordFlag: false })).toBe(false);
  });
  it('gestores e administradores não são obrigados', () => {
    expect(needsProfileCompletion({ ...complete, role: 'hotel_admin', phone: null })).toBe(false);
    expect(needsProfileCompletion({ ...complete, role: 'super_admin', phone: null })).toBe(false);
  });
});

describe('safeNext', () => {
  it('aceita caminhos internos', () => {
    expect(safeNext('/hotel/abc?x=1')).toBe('/hotel/abc?x=1');
  });
  it('rejeita endereços externos e valores estranhos', () => {
    expect(safeNext('https://mau.example')).toBeUndefined();
    expect(safeNext('//mau.example')).toBeUndefined();
    expect(safeNext('/\\mau.example')).toBeUndefined();
    expect(safeNext(undefined)).toBeUndefined();
    expect(safeNext(42)).toBeUndefined();
  });
});
