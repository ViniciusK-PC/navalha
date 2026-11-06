import { runWithRequest } from "@/api/http/request-context";
import { ActionError } from "@/api/lib/actions";
import { serveFile } from "@/api/modules/files/serve";
import { modules } from "@/api/registry";
import { API_BASE_PATH } from "@/shared/api-names";
import { parseJsonWithDates } from "@/shared/json";
import { messages } from "@/shared/i18n/pt-BR";

/**
 * Porta de entrada da API: recebe um `Request` padrão da web e devolve um `Response`.
 * Não depende do Next.js — roda dentro do site (na Vercel, uma função só) ou, no futuro,
 * como projeto separado, sem mudar nada aqui.
 *
 * Endereços (prefixo /api/v1):
 *   GET  /                      lista de módulos e funções
 *   GET  /saude                 verificação de funcionamento
 *   GET  /arquivos/...          fotos enviadas (públicas e privadas)
 *   POST /<módulo>/<função>     chama uma função da API (corpo JSON { args: [...] }, ou multipart para envio de arquivos)
 */
export async function handleApiRequest(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.startsWith(API_BASE_PATH) ? url.pathname.slice(API_BASE_PATH.length) : url.pathname;
  const segments = path.split("/").filter(Boolean).map(decodeSegment);

  try {
    if (request.method === "GET" || request.method === "HEAD") {
      if (segments.length === 0) return json(catalog());
      if (segments[0] === "saude") return json({ ok: true });
      if (segments[0] === "arquivos") return await withRequest(request, () => serveFile(segments.slice(1)));
      return json({ ok: false, error: "Endereço não encontrado." }, 404);
    }

    if (request.method !== "POST") return json({ ok: false, error: "Método não permitido." }, 405);
    if (segments.length !== 2) return json({ ok: false, error: "Endereço não encontrado." }, 404);
    if (!sameOrigin(request)) return json({ ok: false, error: "Origem não permitida." }, 403);

    const [moduleName, functionName] = segments;
    const group = Object.hasOwn(modules, moduleName) ? (modules as Record<string, Record<string, unknown>>)[moduleName] : undefined;
    const fn = group && Object.hasOwn(group, functionName) ? group[functionName] : undefined;
    if (typeof fn !== "function") return json({ ok: false, error: "Função não encontrada." }, 404);

    const args = await readArgs(request);
    if (!args) return json({ ok: false, error: "Corpo da requisição inválido." }, 400);

    return await withRequest(request, async () => respond(await (fn as (...a: unknown[]) => Promise<unknown>)(...args)));
  } catch (error) {
    // Erro esperado (sem login, sem permissão…) lançado fora de uma operação com runAction.
    if (error instanceof ActionError) {
      return json({ ok: false, error: error.message, fieldErrors: error.fieldErrors, status: error.status }, error.status, true);
    }
    console.error("[api]", error);
    return json({ ok: false, error: messages.generic, status: 500 }, 500, true);
  }
}

/** Roda o tratamento com a requisição disponível e anexa os cookies definidos durante a execução. */
async function withRequest(request: Request, run: () => Promise<Response>): Promise<Response> {
  const { value: response, setCookies } = await runWithRequest(request, run);
  for (const cookie of setCookies) response.headers.append("set-cookie", cookie);
  return response;
}

function respond(result: unknown): Response {
  if (result instanceof Response) return result;
  if (result && typeof result === "object" && (result as { ok?: unknown }).ok === false) {
    const status = (result as { status?: unknown }).status;
    return json(result, typeof status === "number" ? status : 422);
  }
  return json(result ?? null);
}

/** `thrown`: a função falhou com exceção (e não devolveu um resultado ok:false) — o cliente deve lançar erro. */
function json(body: unknown, status = 200, thrown = false): Response {
  const headers: Record<string, string> = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
  if (thrown) headers["x-api-thrown"] = "1";
  return new Response(JSON.stringify(body, (_key, value) => (typeof value === "bigint" ? Number(value) : value)), { status, headers });
}

async function readArgs(request: Request): Promise<unknown[] | null> {
  const type = request.headers.get("content-type") ?? "";
  try {
    if (type.startsWith("multipart/form-data")) return [await request.formData()];
    const body = parseJsonWithDates(await request.text()) as { args?: unknown } | null;
    if (!body || body.args === undefined) return [];
    return Array.isArray(body.args) ? body.args : null;
  } catch {
    return null;
  }
}

/** Defesa extra contra pedidos vindos de outros sites (além do cookie SameSite=Lax). */
function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // chamadas do servidor para o servidor não enviam Origin
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? new URL(request.url).host;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function catalog() {
  return {
    name: "Navalha API",
    version: 1,
    modules: Object.fromEntries(Object.entries(modules).map(([name, fns]) => [name, Object.keys(fns).sort()])),
  };
}
