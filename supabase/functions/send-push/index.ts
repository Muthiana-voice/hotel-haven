// Web Push delivery for LUV CONECT. The database trigger authenticates with a
// shared secret stored in Supabase Vault and the Edge Function environment.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

function constantTimeEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const left = encoder.encode(a);
  const right = encoder.encode(b);
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) diff |= left[i] ^ right[i];
  return diff === 0;
}

function retryable(status: number | undefined): boolean {
  return status === undefined || status === 408 || status === 425 || status === 429 || status >= 500;
}

async function sendWithRetry(sub: {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}, payload: string): Promise<{ sent: boolean; expired: boolean; error?: string }> {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        payload,
        { TTL: 60 * 60 * 24 },
      );
      return { sent: true, expired: false };
    } catch (cause) {
      const status = (cause as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) {
        return { sent: false, expired: true, error: 'subscription_expired' };
      }
      if (attempt < 3 && retryable(status)) {
        await new Promise((resolve) => setTimeout(resolve, 250 * attempt));
        continue;
      }
      return { sent: false, expired: false, error: 'http_' + (status ?? 'network') };
    }
  }
  return { sent: false, expired: false, error: 'retry_exhausted' };
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return reply(405, { ok: false, error: 'method_not_allowed' });

  const expectedSecret = Deno.env.get('PUSH_DISPATCH_SECRET');
  const suppliedSecret = req.headers.get('x-push-dispatch-secret') ?? '';
  if (!expectedSecret) return reply(503, { ok: false, error: 'dispatch_secret_not_configured' });
  if (!constantTimeEqual(suppliedSecret, expectedSecret)) return reply(401, { ok: false, error: 'unauthorized' });

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const vapidPublic = Deno.env.get('VAPID_PUBLIC_KEY');
  const vapidPrivate = Deno.env.get('VAPID_PRIVATE_KEY');
  const vapidSubject = Deno.env.get('VAPID_SUBJECT');
  if (!supabaseUrl || !serviceKey) return reply(500, { ok: false, error: 'server_error' });
  if (!vapidPublic || !vapidPrivate || !vapidSubject) return reply(503, { ok: false, error: 'vapid_not_configured' });

  const body = await req.json().catch(() => null) as { notification_id?: unknown } | null;
  const id = typeof body?.notification_id === 'string' ? body.notification_id : '';
  if (!UUID.test(id)) return reply(400, { ok: false, error: 'invalid_request' });

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: notification, error: notificationError } = await admin
    .from('notifications')
    .select('id,user_id,title,message,type')
    .eq('id', id)
    .maybeSingle();
  if (notificationError) {
    console.error('push: notification lookup failed', notificationError.code);
    return reply(500, { ok: false, error: 'server_error' });
  }
  if (!notification) return reply(404, { ok: false, error: 'notification_not_found' });

  const { data: claimed, error: claimError } = await admin.rpc('claim_push_delivery', {
    p_notification_id: id,
  });
  if (claimError) {
    console.error('push: claim failed', claimError.code);
    return reply(500, { ok: false, error: 'server_error' });
  }
  if (claimed !== true) return reply(200, { ok: true, skipped: true });

  const { data: subscriptions, error: subscriptionsError } = await admin
    .from('push_subscriptions')
    .select('id,endpoint,p256dh,auth')
    .eq('user_id', notification.user_id);

  if (subscriptionsError) {
    await admin.from('push_delivery_state').update({
      claimed_at: null,
      last_error: 'subscriptions_lookup_failed',
      updated_at: new Date().toISOString(),
    }).eq('notification_id', id);
    console.error('push: subscription lookup failed', subscriptionsError.code);
    return reply(500, { ok: false, error: 'server_error' });
  }

  if (!subscriptions || subscriptions.length === 0) {
    await admin.from('push_delivery_state').update({
      claimed_at: null,
      last_error: 'no_subscriptions',
      updated_at: new Date().toISOString(),
    }).eq('notification_id', id);
    return reply(200, { ok: true, sent: 0, reason: 'no_subscriptions' });
  }

  webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);
  const payload = JSON.stringify({
    title: notification.title,
    body: notification.message,
    url: '/notificacoes#n-' + notification.id,
    tag: notification.type + ':' + notification.id,
  });

  const outcomes = await Promise.all(subscriptions.map((sub) => sendWithRetry(sub, payload)));
  const sent = outcomes.filter((item) => item.sent).length;
  const expiredIds = subscriptions
    .filter((_, index) => outcomes[index].expired)
    .map((sub) => sub.id);
  const errors = outcomes
    .filter((item) => item.error)
    .map((item) => item.error as string);

  if (expiredIds.length > 0) {
    const { error } = await admin.from('push_subscriptions').delete().in('id', expiredIds);
    if (error) console.error('push: expired subscriptions cleanup failed', error.code);
  }

  const now = new Date().toISOString();
  if (sent > 0) {
    const [stateUpdate, notificationUpdate] = await Promise.all([
      admin.from('push_delivery_state').update({
        claimed_at: null,
        sent_at: now,
        last_error: errors.length ? 'partial_delivery:' + errors.join(',').slice(0, 350) : null,
        updated_at: now,
      }).eq('notification_id', id),
      admin.from('notifications').update({ push_sent_at: now }).eq('id', id).is('push_sent_at', null),
    ]);
    if (stateUpdate.error || notificationUpdate.error) {
      console.error('push: delivery state update failed', stateUpdate.error?.code, notificationUpdate.error?.code);
    }
    return reply(200, { ok: true, sent, failed: errors.length, removed: expiredIds.length });
  }

  await admin.from('push_delivery_state').update({
    claimed_at: null,
    last_error: (errors.join(',') || 'delivery_failed').slice(0, 500),
    updated_at: now,
  }).eq('notification_id', id);

  console.error('push: delivery failed for all subscriptions', errors);
  return reply(502, { ok: false, error: 'delivery_failed', removed: expiredIds.length });
});
