import { describe, expect, it } from 'vitest';
import { formatMzPhone, normalizeMzPhone, whatsappLink } from './phone';

describe('normalizeMzPhone', () => {
  it('aceita número local com espaços', () => {
    expect(normalizeMzPhone('84 123 4567')).toBe('+258841234567');
  });
  it('aceita prefixos internacionais', () => {
    expect(normalizeMzPhone('+258 86 765 4321')).toBe('+258867654321');
    expect(normalizeMzPhone('00258827654321')).toBe('+258827654321');
    expect(normalizeMzPhone('258 87-123-4567')).toBe('+258871234567');
  });
  it('rejeita números inválidos', () => {
    expect(normalizeMzPhone('')).toBeNull();
    expect(normalizeMzPhone('81 123 4567')).toBeNull(); // prefixo inexistente
    expect(normalizeMzPhone('84 123 456')).toBeNull(); // curto
    expect(normalizeMzPhone('84 123 45678')).toBeNull(); // longo
    expect(normalizeMzPhone('+27 84 123 4567')).toBeNull(); // outro país
    expect(normalizeMzPhone('abc')).toBeNull();
  });
});

describe('formatMzPhone / whatsappLink', () => {
  it('formata para leitura', () => {
    expect(formatMzPhone('+258841234567')).toBe('+258 84 123 4567');
    expect(formatMzPhone(null)).toBe('');
  });
  it('cria a ligação do WhatsApp', () => {
    expect(whatsappLink('+258841234567')).toBe('https://wa.me/258841234567');
  });
});
