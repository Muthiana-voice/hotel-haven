import { describe, expect, it } from 'vitest';
import { formatCountdown, nextCountdownValue, resendButtonState, verificationButtonState } from './whatsapp-verification-ui';
describe('lógica da interface de confirmação do WhatsApp', () => {
  it('formata o tempo', () => {
    expect(formatCountdown(60)).toBe('1:00'); expect(formatCountdown(45)).toBe('0:45');
    expect(formatCountdown(0)).toBe('0:00'); expect(formatCountdown(-4)).toBe('0:00');
  });
  it('conta até zero', () => { expect(nextCountdownValue(60)).toBe(59); expect(nextCountdownValue(1)).toBe(0); expect(nextCountdownValue(0)).toBe(0); });
  it('controla o reenvio', () => {
    expect(resendButtonState(45, false)).toEqual({ disabled: true, label: 'Enviar novo código em 0:45' });
    expect(resendButtonState(0, true)).toEqual({ disabled: true, label: 'A enviar…' });
    expect(resendButtonState(0, false)).toEqual({ disabled: false, label: 'Enviar novo código' });
  });
  it('resolve o estado do botão', () => {
    expect(verificationButtonState({ hasPhone: false, phoneSaved: false, verified: false, busy: false })).toBe('no-phone');
    expect(verificationButtonState({ hasPhone: true, phoneSaved: false, verified: false, busy: false })).toBe('save-first');
    expect(verificationButtonState({ hasPhone: true, phoneSaved: true, verified: true, busy: false })).toBe('verified');
    expect(verificationButtonState({ hasPhone: true, phoneSaved: true, verified: false, busy: true })).toBe('busy');
    expect(verificationButtonState({ hasPhone: true, phoneSaved: true, verified: false, busy: false })).toBe('ready');
  });
});
