// Envia por WhatsApp o código de confirmação do número que a conta tem no perfil.
// A pessoa só pede o envio (com a sua sessão); o código é gerado e guardado (só o resumo) na base
// de dados, e vai directamente para o WhatsApp. Nunca é devolvido ao navegador nem escrito nos registos.
import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  bearerToken,
  buildMetaPayload,
  maskPhone,
  metaMessagesUrl,
  parseIssueError,
  readProviderConfig,
  statusForIssueError,
} from './logic.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return reply(405, { ok: false, error: 'method_not_allowed' });

  const token = bearerToken(req.headers.get('Authorization'));
  if (!token) return reply(401, { ok: false, error: 'unauthorized' });

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceKey) return reply(500, { ok: false, error: 'server_error' });

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: userData, error: userError } = await admin.auth.getUser(token);
  if (userError || !userData.user) return reply(401, { ok: false, error: 'unauthorized' });

  // Sem fornecedor configurado, não se gera código nem se gasta nenhum limite.
  const config = readProviderConfig((name) => Deno.env.get(name));
  if (!config) return reply(503, { ok: false, error: 'not_configured' });

  const { data, error } = await admin.rpc('issue_phone_code', { p_user: userData.user.id });
  if (error) {
    const key = parseIssueError(error.message);
    if (key === 'unknown') console.error('issue_phone_code falhou', error.code);
    return reply(statusForIssueError(key), { ok: false, error: key === 'unknown' ? 'server_error' : key, ...(key === 'cooldown' ? { retry_after: 60 } : {}) });
  }

  const issued = (Array.isArray(data) ? data[0] : data) as { verification_id: string; phone: string; code: string } | undefined;
  if (!issued) return reply(500, { ok: false, error: 'server_error' });

  let sent = false;
  try {
    const response = await fetch(metaMessagesUrl(config), {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + config.accessToken, 'Content-Type': 'application/json' },
      body: JSON.stringify(buildMetaPayload(issued.phone, issued.code, config)),
    });
    sent = response.ok;
    if (!response.ok) {
      // Só o estado e o código de erro da Meta; nunca o corpo completo nem o código de confirmação.
      const detail = await response.json().catch(() => null) as { error?: { code?: number; type?: string } } | null;
      console.error('envio WhatsApp falhou', response.status, detail?.error?.code, detail?.error?.type);
    }
  } catch (cause) {
    console.error('envio WhatsApp sem resposta', cause instanceof Error ? cause.name : 'erro');
  }

  await admin.rpc('mark_phone_code_sent', { p_id: issued.verification_id, p_ok: sent });
  if (!sent) return reply(502, { ok: false, error: 'send_failed' });

  return reply(200, { ok: true, expires_in: 600, resend_in: 60, phone_masked: maskPhone(issued.phone) });
});
