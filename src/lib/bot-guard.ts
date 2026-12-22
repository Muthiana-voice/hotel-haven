// Protecção básica no servidor contra robôs. Não substitui uma firewall (ex.: Cloudflare).

const SCANNER_AGENTS = /sqlmap|nikto|nmap|masscan|zgrab|wpscan|dirbuster|gobuster|nuclei|acunetix|havij/i;
const PROBE_PATHS = /^\/(wp-admin|wp-login|wp-content|wp-includes|phpmyadmin|\.env|\.git|vendor\/phpunit)|\.(php|asp|aspx|jsp|cgi)$/i;

// Limite generoso: nas redes móveis muitos clientes partilham o mesmo IP.
const MAX_PER_MINUTE = 300;
let windowStart = 0;
const hits = new Map<string, number>();

function clientIp(request: Request): string | null {
  return (
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    null
  );
}

/** Devolve a resposta de bloqueio, ou null se o pedido pode continuar. */
export function guardRequest(request: Request): Response | null {
  if (SCANNER_AGENTS.test(request.headers.get("user-agent") ?? "")) {
    return new Response("Acesso negado.", { status: 403 });
  }
  if (PROBE_PATHS.test(new URL(request.url).pathname)) {
    return new Response(null, { status: 404 });
  }

  const ip = clientIp(request);
  if (!ip) return null;
  const now = Date.now();
  if (now - windowStart > 60_000) {
    windowStart = now;
    hits.clear();
  }
  const count = (hits.get(ip) ?? 0) + 1;
  hits.set(ip, count);
  if (count > MAX_PER_MINUTE) {
    return new Response("Demasiados pedidos. Tente dentro de um minuto.", {
      status: 429,
      headers: { "retry-after": "60", "content-type": "text/plain; charset=utf-8" },
    });
  }
  return null;
}

export function withSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("x-content-type-options", "nosniff");
  headers.set("referrer-policy", "strict-origin-when-cross-origin");
  headers.set("strict-transport-security", "max-age=31536000");
  // Impede que outros sites metam o nosso dentro de uma moldura (mantém a pré-visualização do Lovable).
  headers.set(
    "content-security-policy",
    "frame-ancestors 'self' https://lovable.dev https://*.lovable.dev https://*.lovable.app",
  );
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
