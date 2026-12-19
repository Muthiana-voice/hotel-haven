// Confirmação do WhatsApp por código: contrato para a interface.
//  1) requestWhatsappCode()  -> a função "send-whatsapp-code" gera o código e envia-o por WhatsApp.
//  2) verifyWhatsappCode(c)  -> a base de dados confirma o código e marca profiles.phone_verified_at.
// A interface só mostra o que estas funções devolvem; nunca vê nem guarda o código enviado.
import { supabase } from '@/integrations/supabase/client';

export const CODE_LENGTH = 6;
export const RESEND_SECONDS = 60;
export const EXPIRES_MINUTES = 10;

export type SendErrorKey =
  | 'unauthorized'
  | 'not_configured'
  | 'no_phone'
  | 'account_inactive'
  | 'already_verified'
  | 'cooldown'
  | 'too_many'
  | 'send_failed'
  | 'server_error'
  | 'network';

export const SEND_ERROR_MESSAGE: Record<SendErrorKey, string> = {
  unauthorized: 'Entre na sua conta para confirmar o WhatsApp.',
  not_configured: 'O envio por WhatsApp ainda não está disponível. Tente mais tarde.',
  no_phone: 'Guarde primeiro o seu número de WhatsApp no perfil.',
  account_inactive: 'Esta conta não pode confirmar o WhatsApp neste momento.',
  already_verified: 'O seu WhatsApp já está confirmado.',
  cooldown: 'Aguarde um minuto antes de pedir um novo código.',
  too_many: 'Pediu demasiados códigos. Tente novamente daqui a uma hora.',
  send_failed: 'Não foi possível enviar a mensagem. Confirme o número e tente novamente.',
  server_error: 'Ocorreu um erro. Tente novamente dentro de instantes.',
  network: 'Sem ligação. Verifique a internet e tente novamente.',
};

export type VerifyStatus =
  | 'verified'
  | 'wrong_code'
  | 'expired'
  | 'too_many_attempts'
  | 'no_active_code'
  | 'invalid_format'
  | 'already_verified'
  | 'error';

export const VERIFY_MESSAGE: Record<VerifyStatus, string> = {
  verified: 'WhatsApp confirmado.',
  wrong_code: 'Código incorrecto.',
  expired: 'O código expirou. Peça um novo.',
  too_many_attempts: 'Demasiadas tentativas. Peça um novo código.',
  no_active_code: 'Não há nenhum código activo. Peça um novo.',
  invalid_format: 'O código tem 6 números.',
  already_verified: 'O seu WhatsApp já está confirmado.',
  error: 'Não foi possível confirmar o código. Tente novamente.',
};

/** Só números, no máximo 6 (aceita "123 456", "123-456" ou o código colado com texto à volta). */
export function cleanCode(input: string): string {
  return input.replace(/\D/g, '').slice(0, CODE_LENGTH);
}

const SEND_KEYS = Object.keys(SEND_ERROR_MESSAGE) as SendErrorKey[];

export function parseSendError(body: unknown): { error: SendErrorKey; retryAfter?: number } {
  const raw = body && typeof body === 'object' ? (body as { error?: unknown; retry_after?: unknown }) : {};
  const error = SEND_KEYS.includes(raw.error as SendErrorKey) ? (raw.error as SendErrorKey) : 'server_error';
  return typeof raw.retry_after === 'number' ? { error, retryAfter: raw.retry_after } : { error };
}

export type RequestCodeResult =
  | { ok: true; expiresIn: number; resendIn: number; phoneMasked: string }
  | { ok: false; error: SendErrorKey; message: string; retryAfter?: number };

/** Pede o envio do código para o número que a conta tem no perfil. */
export async function requestWhatsappCode(): Promise<RequestCodeResult> {
  const { data, error } = await supabase.functions.invoke('send-whatsapp-code', { body: {} });
  if (!error && data && (data as { ok?: boolean }).ok === true) {
    const ok = data as { expires_in?: number; resend_in?: number; phone_masked?: string };
    return { ok: true, expiresIn: ok.expires_in ?? EXPIRES_MINUTES * 60, resendIn: ok.resend_in ?? RESEND_SECONDS, phoneMasked: ok.phone_masked ?? '' };
  }
  const response = (error as { context?: Response } | null)?.context;
  if (!response || typeof response.json !== 'function') {
    return { ok: false, error: 'network', message: SEND_ERROR_MESSAGE.network };
  }
  const parsed = parseSendError(await response.json().catch(() => null));
  return { ok: false, error: parsed.error, message: SEND_ERROR_MESSAGE[parsed.error], ...(parsed.retryAfter ? { retryAfter: parsed.retryAfter } : {}) };
}

export type VerifyCodeResult = { status: VerifyStatus; message: string; attemptsLeft?: number };

type RpcCall = (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;

/** Confirma o código. Em caso de sucesso a base de dados preenche profiles.phone_verified_at. */
export async function verifyWhatsappCode(code: string): Promise<VerifyCodeResult> {
  const rpc = (supabase as unknown as { rpc: RpcCall }).rpc.bind(supabase);
  const { data, error } = await rpc('verify_phone_code', { p_code: cleanCode(code) });
  const result = (data ?? {}) as { status?: string; attempts_left?: number };
  const status: VerifyStatus = !error && result.status && result.status in VERIFY_MESSAGE ? (result.status as VerifyStatus) : 'error';
  const message = status === 'wrong_code' && typeof result.attempts_left === 'number'
    ? VERIFY_MESSAGE.wrong_code + ' Restam ' + result.attempts_left + ' tentativa(s).'
    : VERIFY_MESSAGE[status];
  return typeof result.attempts_left === 'number' ? { status, message, attemptsLeft: result.attempts_left } : { status, message };
}
