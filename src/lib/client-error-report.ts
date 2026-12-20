// Envia para o servidor (e portanto para os logs do Render) os erros que acontecem no navegador.
// Sem isto, um erro de ecrã só aparece na consola do visitante e nunca nos logs.
// O servidor recebe-os em POST /__client-error (ver src/server.ts) e escreve-os com o prefixo [ERRO NO NAVEGADOR].

const alreadySent = new Set<string>();
const MAX_REPORTS_PER_PAGE = 5;

export function reportClientError(error: unknown, origin: string): void {
  if (typeof window === 'undefined') return;
  try {
    const isError = error instanceof Error;
    const message = isError ? error.message : typeof error === 'string' ? error : JSON.stringify(error);
    const stack = isError ? error.stack ?? '' : '';
    const key = origin + '|' + message;
    if (alreadySent.has(key) || alreadySent.size >= MAX_REPORTS_PER_PAGE) return;
    alreadySent.add(key);

    const payload = JSON.stringify({
      origin,
      name: isError ? error.name : typeof error,
      message: String(message ?? '').slice(0, 1000),
      stack: stack.slice(0, 4000),
      // Só o caminho da página: sem parâmetros, para não enviar dados pessoais.
      path: window.location.pathname,
      userAgent: navigator.userAgent,
    });

    const body = new Blob([payload], { type: 'text/plain' });
    if (typeof navigator.sendBeacon === 'function' && navigator.sendBeacon('/__client-error', body)) return;
    void fetch('/__client-error', { method: 'POST', body: payload, keepalive: true, headers: { 'content-type': 'text/plain' } }).catch(() => {});
  } catch {
    // Reportar o erro nunca pode causar outro erro.
  }
}
