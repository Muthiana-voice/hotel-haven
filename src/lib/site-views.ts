// Registo de visualizações: só a página inicial, as páginas de província e as páginas de hotel contam.
// A base de dados exclui os administradores e repete no máximo uma visita por página e sessão a cada
// 30 minutos; aqui evita-se só enviar pedidos desnecessários.

export type ViewKind = 'home' | 'province' | 'hotel';
export type ViewTarget = { kind: ViewKind; key: string | null };

export const VIEW_DEDUPE_MS = 30 * 60 * 1000;

export function viewTargetForPath(pathname: string): ViewTarget | null {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/') return { kind: 'home', key: null };
  const province = path.match(/^\/provincia\/([^/]+)$/);
  if (province) return { kind: 'province', key: decodeURIComponent(province[1]!).slice(0, 80) };
  const hotel = path.match(/^\/hotel\/([^/]+)$/);
  if (hotel) return { kind: 'hotel', key: decodeURIComponent(hotel[1]!).slice(0, 80) };
  return null;
}

export const viewStorageKey = (target: ViewTarget) => target.kind + ':' + (target.key ?? '');

/** Diz se já passaram 30 minutos desde o último envio desta página; se sim, regista o envio em `sent`. */
export function shouldSendView(sent: Record<string, number>, target: ViewTarget, now: number): boolean {
  const key = viewStorageKey(target);
  const last = sent[key];
  if (last !== undefined && now - last < VIEW_DEDUPE_MS) return false;
  sent[key] = now;
  return true;
}
