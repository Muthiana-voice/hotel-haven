// Envia o push (navegador/telemóvel) de uma notificação já criada na tabela notifications.
// Chamada pela base de dados (trigger com pg_net) só com o id da notificação. A função não confia
// em mais nada do pedido: lê a notificação com a chave de serviço e só envia uma vez (push_sent_at).
// O aviso vai para TODOS os dispositivos que a pessoa ativou (cada telemóvel/navegador tem a sua subscrição).
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return reply(405, { ok: false, error: 'method_not_allowed' });

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const vapidPublic = Deno.env.get('VAPID_PUBLIC_KEY');
  const vapidPrivate = Deno.env.get('VAPID_PRIVATE_KEY');
  const vapidSubject = Deno.env.get('VAPID_SUBJECT');
  if (!supabaseUrl || !serviceKey) return reply(500, { ok: false, error: 'server_error' });
  // Sem chaves VAPID, não marca nada como enviado: quando forem configuradas, o envio passa a funcionar.
  if (!vapidPublic || !vapidPrivate || !vapidSubject) return reply(503, { ok: false, error: 'not_configured' });

  const body = await req.json().catch(() => null) as { notification_id?: unknown } | null;
  const id = typeof body?.notification_id === 'string' ? body.notification_id : '';
  if (!UUID.test(id)) return reply(400, { ok: false, error: 'invalid_request' });

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  // Reserva o envio: só uma chamada consegue passar push_sent_at de nulo para preenchido.
  const { data: claimed, error: claimError } = await admin
    .from('notifications')
    .update({ push_sent_at: new Date().toISOString() })
    .eq('id', id)
    .is('push_sent_at', null)
    .select('id,user_id,title,message,type')
    .maybeSingle();
  if (claimError) { console.error('push: erro ao reservar', claimError.code); return reply(500, { ok: false, error: 'server_error' }); }
  if (!claimed) return reply(200, { ok: true, skipped: true });

  const { data: subs, error: subsError } = await admin
    .from('push_subscriptions')
    .select('id,endpoint,p256dh,auth')
    .eq('user_id', claimed.user_id);
  if (subsError) { console.error('push: erro a ler subscrições', subsError.code); return reply(500, { ok: false, error: 'server_error' }); }
  if (!subs || subs.length === 0) return reply(200, { ok: true, sent: 0 });

  webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);
  // Ao tocar no aviso, abre a página de notificações já posicionada nesta notificação.
  const payload = JSON.stringify({
    title: claimed.title,
    body: claimed.message,
    url: '/notificacoes#n-' + claimed.id,
    tag: claimed.type + ':' + claimed.id,
  });

  let sent = 0;
  const expired: string[] = [];
  await Promise.all(subs.map(async (sub) => {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        payload,
        { TTL: 60 * 60 * 24 },
      );
      sent += 1;
    } catch (cause) {
      const status = (cause as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) expired.push(sub.id);
      else console.error('push: envio falhou', status ?? 'sem estado');
    }
  }));

  if (expired.length > 0) await admin.from('push_subscriptions').delete().in('id', expired);
  return reply(200, { ok: true, sent, removed: expired.length });
});
