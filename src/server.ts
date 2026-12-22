import "./lib/error-capture";

import { guardRequest, withSecurityHeaders } from "./lib/bot-guard";
import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// Erros que acontecem no navegador (ecrã "Não foi possível carregar esta página") chegam aqui
// por POST /__client-error e ficam escritos nos logs do Render com o prefixo [ERRO NO NAVEGADOR].
const CLIENT_ERROR_PATH = "/__client-error";
const CLIENT_ERROR_MAX_BYTES = 8_000;
const CLIENT_ERROR_MAX_PER_MINUTE = 30;
let clientErrorWindowStart = 0;
let clientErrorCount = 0;

async function handleClientError(request: Request): Promise<Response> {
  const now = Date.now();
  if (now - clientErrorWindowStart > 60_000) {
    clientErrorWindowStart = now;
    clientErrorCount = 0;
  }
  if (++clientErrorCount > CLIENT_ERROR_MAX_PER_MINUTE) return new Response(null, { status: 204 });

  try {
    const raw = (await request.text()).slice(0, CLIENT_ERROR_MAX_BYTES);
    const report = JSON.parse(raw) as Record<string, unknown>;
    const text = (value: unknown, max: number) => (typeof value === "string" ? value.slice(0, max) : "");
    console.error(
      [
        `[ERRO NO NAVEGADOR] origem=${text(report.origin, 40)} página=${text(report.path, 200)}`,
        `${text(report.name, 80)}: ${text(report.message, 1000)}`,
        text(report.stack, 4000),
        `navegador: ${text(report.userAgent, 300)}`,
      ].join("\n"),
    );
  } catch {
    // Pedido mal formado: ignora.
  }
  return new Response(null, { status: 204 });
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

// Hosting compresses every response at the edge. Never compress a body (gzip, brotli,
// CompressionStream) or set content-encoding here or in a server route: the body gets encoded
// twice and renders garbled.
export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const blocked = guardRequest(request);
      if (blocked) return blocked;
      if (request.method === "POST" && new URL(request.url).pathname === CLIENT_ERROR_PATH) {
        return await handleClientError(request);
      }
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return withSecurityHeaders(await normalizeCatastrophicSsrResponse(response));
    } catch (error) {
      console.error(error);
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};
