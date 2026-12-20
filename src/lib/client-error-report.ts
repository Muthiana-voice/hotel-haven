// Envia para o servidor (e portanto para os logs do Render) os erros que acontecem no navegador.
// Sem isto, um erro de ecrã só aparece na consola do visitante e nunca nos logs.
// O servidor recebe-os em POST /__client-error (ver src/server.ts) e escreve-os com o prefixo [ERRO NO NAVEGADOR].
//
// Chegam aos logs: erros do ecrã de erro (root/route), erros não tratados (window.onerror e
// promessas rejeitadas), qualquer console.error com um Error, e todas as mensagens vermelhas
// (toast.error) mostradas ao visitante, por exemplo "Não foi possível enviar o e-mail".
import { toast } from 'sonner';

const alreadySent = new Set<string>();
const MAX_REPORTS_PER_PAGE = 40;

export function reportClientError(error: unknown, origin: string): void {
  if (typeof window === 'undefined') return;
  try {
    const isError = error instanceof Error;
    const message = isError ? error.message : typeof error === 'string' ? error : JSON.stringify(error);
    const stack = isError ? error.stack ?? '' : '';
    const key = String(message ?? '').slice(0, 300);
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

function toText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value instanceof Error) return value.message;
  try { return JSON.stringify(value) ?? String(value); } catch { return String(value); }
}

function installGlobalErrorReporting(): void {
  const w = window as unknown as { __luvErrorReporting?: boolean };
  if (w.__luvErrorReporting) return;
  w.__luvErrorReporting = true;

  window.addEventListener('error', (event) => {
    reportClientError(event.error ?? event.message, 'window');
  });
  window.addEventListener('unhandledrejection', (event) => {
    reportClientError(event.reason ?? 'promessa rejeitada sem motivo', 'promessa');
  });

  const originalConsoleError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    for (const arg of args) if (arg instanceof Error) reportClientError(arg, 'console');
    originalConsoleError(...args);
  };

  // Mensagens vermelhas mostradas ao visitante: ficam também nos logs do Render.
  const originalToastError = toast.error.bind(toast);
  toast.error = ((message: Parameters<typeof toast.error>[0], data?: Parameters<typeof toast.error>[1]) => {
    reportClientError('toast.error: ' + toText(message), 'mensagem');
    return originalToastError(message, data);
  }) as typeof toast.error;
}

if (typeof window !== 'undefined') installGlobalErrorReporting();
