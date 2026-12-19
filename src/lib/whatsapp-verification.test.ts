import { describe, expect, it } from 'vitest';
import { SEND_ERROR_MESSAGE, VERIFY_MESSAGE, cleanCode, parseSendError } from './whatsapp-verification';
import {
  bearerToken,
  buildMetaPayload,
  maskPhone,
  metaMessagesUrl,
  parseIssueError,
  readProviderConfig,
  statusForIssueError,
} from '../../supabase/functions/send-whatsapp-code/logic';

const env = (values: Record<string, string>) => (name: string) => values[name];
const FULL = { WHATSAPP_ACCESS_TOKEN: 'tok', WHATSAPP_PHONE_NUMBER_ID: '1029384756', WHATSAPP_TEMPLATE_NAME: 'luvconect_codigo' };

describe('código de confirmação do WhatsApp (interface)', () => {
  it('limpa o código: só números, no máximo 6', () => {
    expect(cleanCode('123 456')).toBe('123456');
    expect(cleanCode('Código: 654-321.')).toBe('654321');
    expect(cleanCode('12345678')).toBe('123456');
    expect(cleanCode('abc')).toBe('');
  });

  it('interpreta a resposta de erro da função e cai em erro do servidor se vier lixo', () => {
    expect(parseSendError({ ok: false, error: 'cooldown', retry_after: 60 })).toEqual({ error: 'cooldown', retryAfter: 60 });
    expect(parseSendError({ error: 'too_many' })).toEqual({ error: 'too_many' });
    expect(parseSendError({ error: 'qualquer_coisa' })).toEqual({ error: 'server_error' });
    expect(parseSendError(null)).toEqual({ error: 'server_error' });
    expect(parseSendError('texto')).toEqual({ error: 'server_error' });
  });

  it('todas as mensagens existem em português e nenhuma revela o código', () => {
    for (const text of [...Object.values(SEND_ERROR_MESSAGE), ...Object.values(VERIFY_MESSAGE)]) {
      expect(text.length).toBeGreaterThan(5);
      expect(text).not.toMatch(/\d{6}/);
    }
  });
});

describe('função send-whatsapp-code (lógica)', () => {
  it('traduz os erros da base de dados', () => {
    expect(parseIssueError('whatsapp_code:cooldown')).toBe('cooldown');
    expect(parseIssueError('P0001: whatsapp_code:too_many')).toBe('too_many');
    expect(parseIssueError('whatsapp_code:no_phone')).toBe('no_phone');
    expect(parseIssueError('whatsapp_code:coisa_nova')).toBe('unknown');
    expect(parseIssueError('erro qualquer')).toBe('unknown');
    expect(parseIssueError(undefined)).toBe('unknown');
  });

  it('usa o estado HTTP certo para cada erro', () => {
    expect(statusForIssueError('cooldown')).toBe(429);
    expect(statusForIssueError('too_many')).toBe(429);
    expect(statusForIssueError('already_verified')).toBe(409);
    expect(statusForIssueError('account_inactive')).toBe(403);
    expect(statusForIssueError('no_phone')).toBe(400);
    expect(statusForIssueError('unknown')).toBe(500);
  });

  it('lê a sessão do cabeçalho Authorization', () => {
    expect(bearerToken('Bearer abc.def.ghi')).toBe('abc.def.ghi');
    expect(bearerToken('bearer xyz')).toBe('xyz');
    expect(bearerToken('Basic abc')).toBeNull();
    expect(bearerToken('Bearer')).toBeNull();
    expect(bearerToken(null)).toBeNull();
  });

  it('esconde o meio do número', () => {
    expect(maskPhone('+258841234567')).toBe('+258 84 ••• ••67');
    expect(maskPhone('+258841234567')).not.toContain('1234');
    expect(maskPhone('lixo')).toBe('+258 •• ••• ••••');
  });

  it('sem os três segredos obrigatórios, o envio fica desligado', () => {
    expect(readProviderConfig(env({}))).toBeNull();
    expect(readProviderConfig(env({ ...FULL, WHATSAPP_ACCESS_TOKEN: '' }))).toBeNull();
    expect(readProviderConfig(env({ ...FULL, WHATSAPP_PHONE_NUMBER_ID: 'abc' }))).toBeNull();
    expect(readProviderConfig(env({ ...FULL, WHATSAPP_TEMPLATE_NAME: 'Nome Com Espaços' }))).toBeNull();
  });

  it('com os segredos usa os valores por omissão (pt_PT, v21.0, botão) e aceita alterações', () => {
    expect(readProviderConfig(env(FULL))).toMatchObject({ templateLanguage: 'pt_PT', graphVersion: 'v21.0', templateHasButton: true });
    expect(readProviderConfig(env({ ...FULL, WHATSAPP_TEMPLATE_LANGUAGE: 'pt_BR', WHATSAPP_GRAPH_VERSION: 'v22.0', WHATSAPP_TEMPLATE_HAS_BUTTON: 'false' })))
      .toMatchObject({ templateLanguage: 'pt_BR', graphVersion: 'v22.0', templateHasButton: false });
    expect(readProviderConfig(env({ ...FULL, WHATSAPP_GRAPH_VERSION: 'latest' }))?.graphVersion).toBe('v21.0');
  });

  it('monta a mensagem de modelo da Meta com o código no corpo e no botão', () => {
    const config = readProviderConfig(env(FULL))!;
    expect(metaMessagesUrl(config)).toBe('https://graph.facebook.com/v21.0/1029384756/messages');
    const payload = buildMetaPayload('+258841234567', '123456', config);
    expect(payload.to).toBe('258841234567');
    expect(payload.template.name).toBe('luvconect_codigo');
    expect(payload.template.language.code).toBe('pt_PT');
    expect(payload.template.components).toHaveLength(2);
    expect(JSON.stringify(payload.template.components)).toContain('"text":"123456"');
  });

  it('sem botão no modelo, só vai o corpo', () => {
    const config = readProviderConfig(env({ ...FULL, WHATSAPP_TEMPLATE_HAS_BUTTON: 'false' }))!;
    expect(buildMetaPayload('+258841234567', '123456', config).template.components).toHaveLength(1);
  });
});
