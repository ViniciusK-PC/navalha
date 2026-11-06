import "server-only";
import { cookies, headers } from "next/headers";
import { handleApiRequest } from "@/api";
import type { Api } from "@/api/registry";
import { API_BASE_PATH } from "@/shared/api-names";
import { messages } from "@/shared/i18n/pt-BR";
import { ApiError, createApi, readApiResponse } from "@/web/api/create-api";

/**
 * Cliente da API para o servidor do site (páginas, layouts e rotas do Next).
 * Uso: `const data = await apiServer.clients.getClientsPage(filters)`.
 *
 * É o ÚNICO ponto em que as telas tocam o código da API. Hoje a chamada acontece dentro do mesmo
 * processo (sem rede). Para publicar a API separada, defina a variável API_URL
 * (ex.: https://api.navalha.com.br) — nenhuma tela precisa mudar.
 */

const FORWARDED = ["user-agent", "x-forwarded-for", "x-real-ip", "x-forwarded-host", "x-forwarded-proto"] as const;

async function rawCall(moduleName: string, functionName: string, args: unknown[]): Promise<Response> {
  const incoming = await headers();
  const cookieStore = await cookies();

  const host = incoming.get("x-forwarded-host") ?? incoming.get("host") ?? "localhost:3000";
  const outgoing = new Headers({ "content-type": "application/json", cookie: cookieStore.toString() });
  for (const name of FORWARDED) {
    const value = incoming.get(name);
    if (value) outgoing.set(name, value);
  }
  outgoing.set("x-forwarded-host", host);
  if (!outgoing.has("x-forwarded-proto")) outgoing.set("x-forwarded-proto", host.startsWith("localhost") ? "http" : "https");

  const path = `${API_BASE_PATH}/${moduleName}/${functionName}`;
  const init = { method: "POST", headers: outgoing, body: JSON.stringify({ args }) };
  const remote = process.env.API_URL?.replace(/\/$/, "");

  let response: Response;
  try {
    response = remote
      ? await fetch(remote + path, { ...init, cache: "no-store" })
      : await handleApiRequest(new Request(`http://api.local${path}`, init));
  } catch (error) {
    console.error("[api-server]", error);
    throw new ApiError(messages.generic, 502);
  }

  forwardCookies(response, cookieStore);
  return response;
}

async function serverCall(moduleName: string, functionName: string, args: unknown[]): Promise<unknown> {
  return readApiResponse(await rawCall(moduleName, functionName, args), messages.generic);
}

/** Repassa os cookies definidos pela API (ex.: login) ao navegador, quando o Next permite (rotas e ações). */
function forwardCookies(response: Response, store: Awaited<ReturnType<typeof cookies>>) {
  for (const raw of response.headers.getSetCookie()) {
    const [pair, ...attributes] = raw.split(";").map((part) => part.trim());
    const index = pair.indexOf("=");
    if (index < 1) continue;
    const name = pair.slice(0, index);
    const value = decodeURIComponent(pair.slice(index + 1));
    const options: Parameters<typeof store.set>[2] = {};
    for (const attribute of attributes) {
      const [key, ...rest] = attribute.split("=");
      const v = rest.join("=");
      switch (key.toLowerCase()) {
        case "path": options.path = v; break;
        case "expires": options.expires = new Date(v); break;
        case "max-age": options.maxAge = Number(v); break;
        case "httponly": options.httpOnly = true; break;
        case "secure": options.secure = true; break;
        case "samesite": options.sameSite = v.toLowerCase() as "lax" | "strict" | "none"; break;
      }
    }
    try {
      store.set(name, value, options);
    } catch {
      // Durante a renderização de uma página o Next não deixa gravar cookies; as leituras não precisam.
    }
  }
}

export const apiServer = createApi(serverCall);

/**
 * Para downloads (CSV, ZIP): devolve a resposta da API como veio, para a rota do Next repassar ao navegador.
 * Ex.: `return apiServerRaw("clients", "exportClientsCsv")`.
 */
export function apiServerRaw<M extends keyof Api, F extends keyof Api[M] & string>(
  moduleName: M & string,
  functionName: F,
  ...args: Api[M][F] extends (...a: infer A) => unknown ? A : never
): Promise<Response> {
  return rawCall(moduleName, functionName, args);
}
