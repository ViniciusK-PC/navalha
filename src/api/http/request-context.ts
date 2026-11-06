import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Contexto da requisição atual da API (cookies, cabeçalhos, memória por requisição).
 * Não depende do Next.js: a API só enxerga um `Request` padrão da web.
 */
export type CookieOptions = {
  httpOnly?: boolean;
  sameSite?: "lax" | "strict" | "none";
  secure?: boolean;
  path?: string;
  expires?: Date;
  maxAge?: number;
};

type RequestStore = {
  request: Request;
  cookies: Map<string, string>;
  /** Valores de Set-Cookie a enviar na resposta. */
  setCookies: string[];
  memo: Map<string, unknown>;
};

const storage = new AsyncLocalStorage<RequestStore>();

function parseCookies(header: string | null): Map<string, string> {
  const map = new Map<string, string>();
  for (const part of (header ?? "").split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    const name = part.slice(0, index).trim();
    if (!name) continue;
    let value = part.slice(index + 1).trim();
    if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
    try {
      value = decodeURIComponent(value);
    } catch {}
    map.set(name, value);
  }
  return map;
}

/** Executa `fn` com a requisição disponível para o resto do código da API. */
export async function runWithRequest<T>(request: Request, fn: () => Promise<T>): Promise<{ value: T; setCookies: string[] }> {
  const store: RequestStore = {
    request,
    cookies: parseCookies(request.headers.get("cookie")),
    setCookies: [],
    memo: new Map(),
  };
  const value = await storage.run(store, fn);
  return { value, setCookies: store.setCookies };
}

function store(): RequestStore {
  const current = storage.getStore();
  if (!current) throw new Error("Esta função só pode ser usada durante uma requisição da API.");
  return current;
}

export function getHeader(name: string): string | null {
  return store().request.headers.get(name);
}

/** IP de quem chamou (atrás da Vercel/proxy vem em x-forwarded-for). */
export function getClientIp(): string {
  const forwarded = getHeader("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || getHeader("x-real-ip") || "local";
}

export function getCookie(name: string): string | undefined {
  return store().cookies.get(name);
}

export function setCookie(name: string, value: string, options: CookieOptions = {}): void {
  const s = store();
  s.cookies.set(name, value);
  s.setCookies.push(serializeCookie(name, value, options));
}

export function deleteCookie(name: string): void {
  const s = store();
  s.cookies.delete(name);
  s.setCookies.push(serializeCookie(name, "", { path: "/", maxAge: 0, expires: new Date(0) }));
}

function serializeCookie(name: string, value: string, o: CookieOptions): string {
  const parts = [`${name}=${encodeURIComponent(value)}`];
  parts.push(`Path=${o.path ?? "/"}`);
  if (o.maxAge !== undefined) parts.push(`Max-Age=${Math.floor(o.maxAge)}`);
  if (o.expires) parts.push(`Expires=${o.expires.toUTCString()}`);
  if (o.httpOnly) parts.push("HttpOnly");
  if (o.secure) parts.push("Secure");
  if (o.sameSite) parts.push(`SameSite=${o.sameSite[0].toUpperCase()}${o.sameSite.slice(1)}`);
  return parts.join("; ");
}

/** Guarda o resultado durante a requisição (para não repetir a mesma consulta). */
export function memoize<T>(key: string, compute: () => Promise<T>): Promise<T> {
  const memo = store().memo;
  if (!memo.has(key)) {
    const promise = compute().catch((error) => {
      memo.delete(key);
      throw error;
    });
    memo.set(key, promise);
  }
  return memo.get(key) as Promise<T>;
}
