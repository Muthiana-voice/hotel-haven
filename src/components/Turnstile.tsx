import { useEffect, useRef } from 'react';

// Site Key do Turnstile: é pública. A Secret Key fica apenas no Supabase.
const SITE_KEY = '0x4AAAAAAHAIVQrtktHjgdX3';
const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

type TurnstileApi = {
  render: (element: HTMLElement, options: Record<string, unknown>) => string;
  remove: (id: string) => void;
};

declare global {
  interface Window { turnstile?: TurnstileApi }
}

/** Mostra a verificação anti-robôs. Mudar `round` gera um novo código (cada um só serve uma vez). */
export function Turnstile({ round, onToken }: { round: number; onToken: (token: string | undefined) => void }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let widgetId: string | undefined;
    let cancelled = false;
    onToken(undefined);

    function render() {
      if (cancelled || widgetId || !box.current || !window.turnstile) return;
      widgetId = window.turnstile.render(box.current, {
        sitekey: SITE_KEY,
        language: 'pt',
        callback: (token: string) => onToken(token),
        'expired-callback': () => onToken(undefined),
        'error-callback': () => onToken(undefined),
      });
    }

    let script = document.querySelector<HTMLScriptElement>('script[src="' + SCRIPT_URL + '"]');
    if (!script) {
      script = document.createElement('script');
      script.src = SCRIPT_URL;
      script.async = true;
      document.head.appendChild(script);
    }
    script.addEventListener('load', render);
    render();

    return () => {
      cancelled = true;
      script?.removeEventListener('load', render);
      if (widgetId) window.turnstile?.remove(widgetId);
    };
  }, [round, onToken]);

  return <div ref={box} className='mt-4 flex justify-center' />;
}
