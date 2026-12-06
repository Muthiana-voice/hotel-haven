// WhatsApp / telemóvel de Moçambique. Guardado sempre em formato internacional (+258XXXXXXXXX).
// Prefixos móveis: 82/83 (Tmcel), 84/85 (Vodacom), 86/87 (Movitel). A mesma regra existe na base de dados.

const MZ_MOBILE = /^8[2-7]\d{7}$/;

/** Aceita "84 123 4567", "+258 84 123 4567", "00258841234567", etc. Devolve "+258841234567" ou null. */
export function normalizeMzPhone(input: string): string | null {
  let digits = input.replace(/[\s().-]/g, '');
  if (digits.startsWith('+')) digits = digits.slice(1);
  else if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('258') && digits.length === 12) digits = digits.slice(3);
  return MZ_MOBILE.test(digits) ? '+258' + digits : null;
}

/** "+258841234567" -> "+258 84 123 4567". Devolve o texto original se não tiver o formato esperado. */
export function formatMzPhone(e164: string | null | undefined): string {
  if (!e164) return '';
  const match = /^\+258(\d{2})(\d{3})(\d{4})$/.exec(e164);
  return match ? '+258 ' + match[1] + ' ' + match[2] + ' ' + match[3] : e164;
}

/** Ligação wa.me para abrir a conversa no WhatsApp. */
export function whatsappLink(e164: string): string {
  return 'https://wa.me/' + e164.replace(/\D/g, '');
}
