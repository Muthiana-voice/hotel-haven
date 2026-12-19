export type VerificationButtonState = 'no-phone' | 'save-first' | 'verified' | 'busy' | 'ready';
export function verificationButtonState(input: { hasPhone: boolean; phoneSaved: boolean; verified: boolean; busy: boolean }): VerificationButtonState {
  if (!input.hasPhone) return 'no-phone';
  if (!input.phoneSaved) return 'save-first';
  if (input.verified) return 'verified';
  if (input.busy) return 'busy';
  return 'ready';
}
export function formatCountdown(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  return String(Math.floor(seconds / 60)) + ':' + String(seconds % 60).padStart(2, '0');
}
export function resendButtonState(secondsRemaining: number, busy: boolean): { disabled: boolean; label: string } {
  if (busy) return { disabled: true, label: 'A enviar…' };
  const remaining = Math.max(0, Math.ceil(secondsRemaining));
  if (remaining > 0) return { disabled: true, label: 'Enviar novo código em ' + formatCountdown(remaining) };
  return { disabled: false, label: 'Enviar novo código' };
}
export function nextCountdownValue(current: number): number { return Math.max(0, Math.floor(current) - 1); }
