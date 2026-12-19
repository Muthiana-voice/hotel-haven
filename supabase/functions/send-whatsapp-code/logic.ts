// Lógica pura da função "send-whatsapp-code" (sem Deno nem rede), para poder ser testada no vitest.

export type IssueErrorKey = 'no_phone' | 'account_inactive' | 'already_verified' | 'cooldown' | 'too_many' | 'unknown';

/** A base de dados devolve erros "whatsapp_code:<motivo>". */
export function parseIssueError(message: string | undefined | null): IssueErrorKey {
  const match = /whatsapp_code:([a-z_]+)/.exec(message ?? '');
  const key = match?.[1];
  if (key === 'no_phone' || key === 'account_inactive' || key === 'already_verified' || key === 'cooldown' || key === 'too_many') return key;
  return 'unknown';
}

export function statusForIssueError(key: IssueErrorKey): number {
  switch (key) {
    case 'cooldown':
    case 'too_many':
      return 429;
    case 'already_verified':
      return 409;
    case 'account_inactive':
      return 403;
    case 'no_phone':
      return 400;
    default:
      return 500;
  }
}

export function bearerToken(header: string | null | undefined): string | null {
  const match = /^Bearer\s+(\S+)$/i.exec(header ?? '');
  return match?.[1] ?? null;
}

/** "+258841234567" -> "+258 84 ••• ••67" (nunca devolve o número completo). */
export function maskPhone(e164: string): string {
  const match = /^\+258(\d{2})\d{3}\d{2}(\d{2})$/.exec(e164);
  return match ? '+258 ' + match[1] + ' ••• ••' + match[2] : '+258 •• ••• ••••';
}

export type ProviderConfig = {
  accessToken: string;
  phoneNumberId: string;
  templateName: string;
  templateLanguage: string;
  graphVersion: string;
  templateHasButton: boolean;
};

/** Lê os segredos do fornecedor (WhatsApp Cloud API da Meta). Sem os 3 obrigatórios, devolve null. */
export function readProviderConfig(get: (name: string) => string | undefined): ProviderConfig | null {
  const accessToken = get('WHATSAPP_ACCESS_TOKEN')?.trim();
  const phoneNumberId = get('WHATSAPP_PHONE_NUMBER_ID')?.trim();
  const templateName = get('WHATSAPP_TEMPLATE_NAME')?.trim();
  if (!accessToken || !phoneNumberId || !templateName) return null;
  if (!/^\d{5,30}$/.test(phoneNumberId) || !/^[a-z0-9_]{1,512}$/.test(templateName)) return null;
  return {
    accessToken,
    phoneNumberId,
    templateName,
    templateLanguage: get('WHATSAPP_TEMPLATE_LANGUAGE')?.trim() || 'pt_PT',
    graphVersion: /^v\d+\.\d+$/.test(get('WHATSAPP_GRAPH_VERSION')?.trim() ?? '') ? get('WHATSAPP_GRAPH_VERSION')!.trim() : 'v21.0',
    templateHasButton: (get('WHATSAPP_TEMPLATE_HAS_BUTTON')?.trim().toLowerCase() ?? 'true') !== 'false',
  };
}

export const metaMessagesUrl = (config: ProviderConfig) =>
  'https://graph.facebook.com/' + config.graphVersion + '/' + config.phoneNumberId + '/messages';

/**
 * Mensagem com o modelo de "autenticação" da Meta: o código vai no corpo e, quando o modelo tem o
 * botão "copiar código", também no botão.
 */
export function buildMetaPayload(phoneE164: string, code: string, config: ProviderConfig) {
  const components: unknown[] = [{ type: 'body', parameters: [{ type: 'text', text: code }] }];
  if (config.templateHasButton) {
    components.push({ type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: code }] });
  }
  return {
    messaging_product: 'whatsapp',
    to: phoneE164.replace(/\D/g, ''),
    type: 'template',
    template: { name: config.templateName, language: { code: config.templateLanguage }, components },
  };
}
