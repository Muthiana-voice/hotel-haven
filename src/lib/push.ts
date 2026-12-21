import { supabase } from '@/integrations/supabase/client';

// Chave pública VAPID (não é segredo). A chave privada fica só nos Secrets do Supabase.
const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;

export type PushState = 'unsupported' | 'not-configured' | 'denied' | 'off' | 'on';

function urlBase64ToUint8Array(base64: string) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
}

function pushSupported() {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

async function currentSubscription() {
  const registration = await navigator.serviceWorker.getRegistration('/sw.js');
  return registration ? registration.pushManager.getSubscription() : null;
}

export async function getPushState(): Promise<PushState> {
  if (!VAPID_PUBLIC_KEY) return 'not-configured';
  if (!pushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  try {
    return (await currentSubscription()) ? 'on' : 'off';
  } catch {
    return 'off';
  }
}

// Guarda a subscrição deste dispositivo na conta atual. Cada telemóvel/navegador tem a sua própria.
async function saveSubscription(subscription: PushSubscription): Promise<string | null> {
  const json = subscription.toJSON();
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!json.endpoint || !p256dh || !auth) return 'Subscrição incompleta.';
  const { error } = await supabase.rpc('save_push_subscription' as never, { p_endpoint: json.endpoint, p_p256dh: p256dh, p_auth: auth } as never);
  return error ? (error as { message: string }).message : null;
}

// Deve ser chamada a partir de um clique do utilizador (os navegadores exigem-no).
export async function enablePush(): Promise<void> {
  if (!VAPID_PUBLIC_KEY) throw new Error('Os avisos ainda não estão configurados.');
  if (!pushSupported()) throw new Error('Este navegador não suporta avisos.');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Permissão para avisos não concedida.');

  const registration = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  const subscribe = () => registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) });

  let subscription = (await registration.pushManager.getSubscription()) ?? (await subscribe());
  let problem = await saveSubscription(subscription);

  // Se este dispositivo ficou ligado a outra conta (telemóvel partilhado), cria uma subscrição nova para esta conta.
  if (problem && problem.includes('outra conta')) {
    await subscription.unsubscribe().catch(() => undefined);
    subscription = await subscribe();
    problem = await saveSubscription(subscription);
  }

  if (problem) {
    await subscription.unsubscribe().catch(() => undefined);
    throw new Error('Não foi possível ativar os avisos neste dispositivo: ' + problem);
  }
}

export async function disablePush(): Promise<void> {
  if (!pushSupported()) return;
  const subscription = await currentSubscription();
  if (!subscription) return;
  const db = supabase as unknown as {
    from: (table: string) => { delete: () => { eq: (column: string, value: string) => Promise<{ error: { message: string } | null }> } };
  };
  const { error } = await db.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint);
  if (error) throw new Error('Não foi possível remover a subscrição deste dispositivo: ' + error.message);
  const removed = await subscription.unsubscribe();
  if (!removed) throw new Error('O navegador não confirmou a desactivação dos avisos.');
}
