import { describe, expect, it } from 'vitest';
import { formatCountdown, getStartVerificationMessage, nextCountdownValue, whatsappConfirmationLink } from './whatsapp-verification-ui';

describe('interface de confirmação do WhatsApp', () => {
  it('formata a contagem decrescente', () => {
    expect(formatCountdown(900)).toBe('15:00');
    expect(formatCountdown(45)).toBe('0:45');
    expect(formatCountdown(0)).toBe('0:00');
  });
  it('conta até zero sem valores negativos', () => {
    expect(nextCountdownValue(3)).toBe(2);
    expect(nextCountdownValue(0)).toBe(0);
  });
  it('cria a ligação wa.me com número sem + e mensagem codificada', () => {
    expect(whatsappConfirmationLink('+258 84 123 4567', '004271')).toBe('https://wa.me/258841234567?text=Confirmo%20o%20meu%20n%C3%BAmero%20no%20LUV%20CONECT.%20C%C3%B3digo%3A%20004271');
  });
  it('mapeia todos os estados indicados pelo RPC', () => {
    expect(getStartVerificationMessage('not_configured')).toBe('Confirmação indisponível de momento.');
    expect(getStartVerificationMessage('no_phone')).toContain('Adicione e guarde');
    expect(getStartVerificationMessage('account_inactive')).toContain('não pode confirmar');
    expect(getStartVerificationMessage('already_verified')).toContain('já está confirmado');
    expect(getStartVerificationMessage('cooldown')).toContain('Aguarde');
    expect(getStartVerificationMessage('too_many')).toBe('Demasiadas tentativas, tenta mais tarde.');
  });
});
