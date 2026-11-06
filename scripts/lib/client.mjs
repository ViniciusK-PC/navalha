// Cliente de testes: navega no sistema como um navegador (cookies + chamadas à API em /api/v1).
// Uso: node scripts/teste-fase-1.mjs (com `npm run dev` rodando).

export const BASE = process.env.BASE_URL ?? "http://localhost:3000";

export class Client {
  cookies = new Map();
  // Cada "visitante" de teste tem o próprio IP; senão o limite de tentativas (guardado no banco) bloquearia as rodadas seguidas.
  ip = `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;

  cookieHeader() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
  }

  store(res) {
    for (const raw of res.headers.getSetCookie?.() ?? []) {
      const [pair, ...attrs] = raw.split(";");
      const [name, ...rest] = pair.split("=");
      const expired = attrs.some((a) => /expires=thu, 01 jan 1970/i.test(a) || /max-age=0/i.test(a.trim()));
      if (expired) this.cookies.delete(name.trim());
      else this.cookies.set(name.trim(), rest.join("="));
    }
  }

  async get(pathname, { follow = false } = {}) {
    const res = await fetch(BASE + pathname, {
      redirect: follow ? "follow" : "manual",
      headers: { cookie: this.cookieHeader(), "x-forwarded-for": this.ip },
    });
    this.store(res);
    const body = await res.text();
    return { status: res.status, location: res.headers.get("location"), body };
  }

  /**
   * Chama uma função da API pelo nome (ex.: "signUp"), como o navegador faz: POST /api/v1/<módulo>/<função>.
   * O primeiro parâmetro (página de onde a chamada "sairia") é ignorado; continua aqui só para os testes antigos.
   * Devolve { status, redirect, result, raw } — `redirect` vem de `data.redirectTo`.
   */
  async action(_pagePath, exportName, ...args) {
    const moduleName = await moduleOf(exportName);
    const res = await fetch(`${BASE}/api/v1/${moduleName}/${exportName}`, {
      method: "POST",
      redirect: "manual",
      headers: { "content-type": "application/json", cookie: this.cookieHeader(), "x-forwarded-for": this.ip },
      body: JSON.stringify({ args }),
    });
    this.store(res);
    const text = await res.text();
    let result;
    try {
      result = text ? JSON.parse(text) : undefined;
    } catch {
      result = undefined;
    }
    const redirect = result?.ok && typeof result.data?.redirectTo === "string" ? result.data.redirectTo : null;
    return { status: res.status, redirect, result, raw: text };
  }
}

let catalog;
/** Descobre em qual módulo da API está a função (lista pública em GET /api/v1). */
async function moduleOf(exportName) {
  if (!catalog) {
    const res = await fetch(`${BASE}/api/v1`);
    const index = await res.json();
    catalog = new Map();
    for (const [moduleName, fns] of Object.entries(index.modules)) {
      for (const fn of fns) catalog.set(fn, [...(catalog.get(fn) ?? []), moduleName]);
    }
  }
  const modules = catalog.get(exportName);
  if (!modules) throw new Error(`Função "${exportName}" não encontrada na API`);
  if (modules.length > 1) throw new Error(`Função "${exportName}" existe em mais de um módulo: ${modules.join(", ")}`);
  return modules[0];
}

/**
 * Link do e-mail de teste mais recente (página /dev/emails) que contenha o trecho informado.
 * Com `to`, considera só e-mails enviados para esse endereço.
 */
export async function lastEmailLink(client, contains, to) {
  const { body } = await client.get("/dev/emails");
  const decoded = body.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");
  // Cada e-mail é um <details>; a página lista do mais novo para o mais antigo.
  const blocks = decoded.split("<details").slice(1);
  for (const block of blocks) {
    if (to && !block.includes(to)) continue;
    const link = [...block.matchAll(/https?:\/\/[^"<\s\\]+/g)].map((m) => m[0]).find((u) => u.includes(contains));
    if (link) return link;
  }
  throw new Error(`Nenhum e-mail${to ? ` para ${to}` : ""} com link contendo "${contains}"`);
}

let failures = 0;
export function check(condition, message, extra) {
  if (condition) console.log(`  ✓ ${message}`);
  else {
    failures++;
    console.log(`  ✗ ${message}`);
    if (extra !== undefined) console.log("    →", typeof extra === "string" ? extra.slice(0, 400) : JSON.stringify(extra).slice(0, 400));
  }
}

export function section(title) {
  console.log(`\n${title}`);
}

export function finish() {
  console.log(failures ? `\n${failures} verificação(ões) falharam.` : "\nTudo certo!");
  process.exit(failures ? 1 : 0);
}

export const unique = Date.now().toString(36);
