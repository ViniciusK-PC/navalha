// Confere a separação entre as camadas do projeto:
//   src/api     → o servidor (banco, regras, login). Não conhece telas, React nem Next.
//   src/web     → as telas (componentes). Fala com o servidor só pela API.
//   src/app     → as rotas do Next (parte das telas).
//   src/shared  → o que os dois lados usam (validações, permissões, textos). Sem banco e sem React.
// Uso: npm run check:camadas
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const SRC = path.resolve("src");
const problems = [];

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}

const rel = (p) => path.relative(SRC, p).replace(/\\/g, "/");
const layerOf = (r) => (r.startsWith("api/") ? "api" : r.startsWith("shared/") ? "shared" : r.startsWith("web/") ? "web" : r.startsWith("app/") ? "app" : "outro");

// Pontes permitidas — os únicos arquivos fora de src/api que importam o código da API em tempo de execução:
//  - o cliente do servidor do Next (páginas chamam a API dentro do mesmo processo);
//  - a rota que entrega /api/v1/* para a API.
const BRIDGES = new Set(["web/api/server.ts", "app/api/v1/[[...caminho]]/route.ts"]);

const IMPORT_RE = /(?:^|\n)\s*(import|export)\s+(type\s+)?([^;]*?)\s*from\s*["']([^"']+)["']|(?:^|\n)\s*import\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g;

function isTypeOnly(isTypeKeyword, clause) {
  if (isTypeKeyword) return true;
  const m = clause.match(/^\{([\s\S]*)\}$/);
  if (!m) return false;
  const items = m[1].split(",").map((s) => s.trim()).filter(Boolean);
  return items.length > 0 && items.every((i) => i.startsWith("type "));
}

for (const file of walk(SRC)) {
  const r = rel(file);
  const layer = layerOf(r);
  const text = readFileSync(file, "utf8");
  let m;
  IMPORT_RE.lastIndex = 0;
  while ((m = IMPORT_RE.exec(text))) {
    const spec = m[4] ?? m[5] ?? m[6];
    if (!spec) continue;
    const typeOnly = m[4] ? isTypeOnly(!!m[2], (m[3] ?? "").trim()) : false;

    if (layer === "api") {
      if (spec.startsWith("@/web/") || spec.startsWith("@/app/")) problems.push(`${r}: a API não pode importar das telas (${spec})`);
      if (/^(react|react-dom|next)(\/|$)/.test(spec)) problems.push(`${r}: a API não pode depender de React/Next (${spec})`);
    }
    if (layer === "shared") {
      if (/^@\/(api|web|app)\//.test(spec) && !typeOnly) problems.push(`${r}: o compartilhado não pode importar de api/web (${spec})`);
      if (/^(react|react-dom|next|drizzle-orm|postgres)(\/|$)/.test(spec)) problems.push(`${r}: o compartilhado não pode usar ${spec}`);
    }
    if ((layer === "web" || layer === "app") && spec.startsWith("@/api")) {
      if (!typeOnly && !BRIDGES.has(r)) problems.push(`${r}: as telas só falam com a API pelo cliente (@/web/api) — importe apenas tipos de ${spec}`);
    }
  }

  // Arquivos expostos pela API só podem exportar funções async (cada uma vira um endereço público).
  if (/^api\/modules\/[^/]+\/(actions|invite-actions|pages)\.ts$/.test(r)) {
    for (const line of text.split("\n")) {
      if (/^export\s+(const|let|var|class|default|enum)\b/.test(line) || /^export\s+function\s/.test(line) || /^export\s*\{/.test(line) || /^export\s+\*/.test(line)) {
        problems.push(`${r}: só é permitido exportar "async function" (e tipos): ${line.trim().slice(0, 80)}`);
      }
    }
  }
  if (/^api\/modules\/[^/]+\/(actions|invite-actions|pages)\.ts$/.test(r) && /^["']use (server|client)["']/.test(text.trimStart())) {
    problems.push(`${r}: não use "use server"/"use client" na API`);
  }
}

if (problems.length) {
  console.log(`Problemas de camadas (${problems.length}):\n` + problems.map((p) => " - " + p).join("\n"));
  process.exit(1);
}
console.log("Camadas ok: a API não conhece as telas, e as telas só falam com a API pelo cliente.");
