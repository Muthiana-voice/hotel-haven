import { useEffect } from 'react';
import { useRouterState } from '@tanstack/react-router';
import { supabase } from '@/integrations/supabase/client';
import { shouldSendView, viewTargetForPath } from '@/lib/site-views';

const SESSION_KEY = 'luvconect:sid';
const SENT_KEY = 'luvconect:views';

function sessionId(): string {
  try {
    const saved = window.sessionStorage.getItem(SESSION_KEY);
    if (saved) return saved;
    const created = (window.crypto?.randomUUID?.() ?? String(Date.now()) + Math.random().toString(16).slice(2)).replace(/[^A-Za-z0-9-]/g, '');
    window.sessionStorage.setItem(SESSION_KEY, created);
    return created;
  } catch {
    return String(Date.now()) + Math.random().toString(16).slice(2);
  }
}

/**
 * Regista a visita à página actual (sem IP nem dados pessoais). Os administradores com sessão iniciada
 * são excluídos na base de dados; falhas nunca incomodam quem está a navegar.
 */
export function PageViewTracker() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    const target = viewTargetForPath(pathname);
    if (!target) return;
    let sent: Record<string, number> = {};
    try {
      sent = JSON.parse(window.sessionStorage.getItem(SENT_KEY) ?? '{}') as Record<string, number>;
    } catch {
      sent = {};
    }
    if (!shouldSendView(sent, target, Date.now())) return;
    try {
      window.sessionStorage.setItem(SENT_KEY, JSON.stringify(sent));
    } catch {
      /* armazenamento opcional */
    }
    void supabase.rpc('record_site_view', { p_session: sessionId(), p_kind: target.kind, ...(target.key ? { p_key: target.key } : {}) }).then(
      () => undefined,
      () => undefined,
    );
  }, [pathname]);

  return null;
}
