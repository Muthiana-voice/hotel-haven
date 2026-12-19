export function formatCountdown(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  return String(Math.floor(seconds / 60)) + ':' + String(seconds % 60).padStart(2, '0');
}
export function nextCountdownValue(current: number): number {
  return Math.max(0, Math.floor(current) - 1);
}
export function whatsappConfirmationLink(businessNumber: string, code: string): string {
  const digits = businessNumber.replace(/\D/g, '');
  const message = 'Confirmo o meu número no LUV CONECT. Código: ' + code;
  return 'https://wa.me/' + digits + '?text=' + encodeURIComponent(message);
}
export function getStartVerificationMessage(status: string): string {
  switch (status) {
    case 'not_configured': return 'Confirmação indisponível de momento.';
    case 'no_phone': return 'Adicione e guarde primeiro o seu número de WhatsApp no perfil.';
    case 'account_inactive': return 'Esta conta não pode confirmar o WhatsApp neste momento.';
    case 'already_verified': return 'O seu WhatsApp já está confirmado.';
    case 'cooldown': return 'Aguarde o tempo indicado antes de gerar outro código.';
    case 'too_many': return 'Demasiadas tentativas, tenta mais tarde.';
    default: return 'Não foi possível iniciar a confirmação. Tente novamente.';
  }
}
